import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const dir = mkdtempSync(join(tmpdir(), "postly-ui-"));
const port = process.env.TEST_PORT || "45173";
const env = { ...process.env, POSTLY_DIR: dir, PORT: port, OPENAI_API_KEY: "" };
const web = spawn(
  process.execPath,
  ["--import", "./fixtures/oauth-mock.mjs", "server.js", "--prod"],
  {
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  },
);
const client = new Client({ name: "postly-campaign-test", version: "1.0" });
let browser;
try {
  await Promise.race([
    once(web.stdout, "data", { signal: AbortSignal.timeout(10000) }),
    once(web, "exit").then(() => {
      throw Error("Web server failed to start");
    }),
  ]);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage({
    viewport: { width: 1300, height: 900 },
  });
  page.setDefaultTimeout(8500);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.goto("http://127.0.0.1:" + port + "/?mcp=1");
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => {
          window.lastCopy = value;
        },
      },
    }),
  );
  const copied = () => page.evaluate(() => window.lastCopy);
  const snippet = page.locator(".mcpSnippet textarea");
  await snippet.waitFor();
  await page.screenshot({ path: ".data/mcp-connect.png" });
  await click("Sao chép prompt kết nối");
  const prompt = await copied();
  assert.equal(prompt, await snippet.inputValue());
  assert.match(prompt, /connection_status/);
  assert.ok(!prompt.includes("OPENAI_API_KEY"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".data/mcp-small.png" });
  assert.ok(
    await page
      .locator("dialog")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
  );
  await click("Kiểm tra");
  await click("Sao chép prompt kiểm tra");
  assert.match(await copied(), /connection_status/);
  await click("Cấu hình JSON");
  await click("Sao chép cấu hình");
  const configText = await copied();
  assert.ok(prompt.endsWith(configText));
  const launch = JSON.parse(configText).mcpServers.postly;
  assert.equal(launch.command, process.execPath);
  assert.deepEqual(launch.args, [join(process.cwd(), "mcp.js")]);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error("denied");
    };
  });
  await click("Sao chép cấu hình");
  await page.getByText(/Đã chọn nội dung/).waitFor();
  assert.ok(
    await snippet.evaluate(
      (el) => el.selectionEnd - el.selectionStart === el.value.length,
    ),
  );
  await click("Đóng");
  await page.setViewportSize({ width: 1300, height: 900 });
  await click("Tích hợp MCP");
  await page.getByRole("button", { name: "Sao chép prompt kết nối" }).waitFor();
  await click("Đóng");
  await click("AI Studio");
  await click("Chiến dịch MCP");
  await click("Tạo chiến dịch cá nhân");
  await page.getByLabel("Mục tiêu chiến dịch").fill("Chiến dịch đầu năm");
  await page.screenshot({ path: ".data/campaign.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".data/campaign-small.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await click("Lưu yêu cầu cho AI");
  await page.getByText("Chờ AI xử lý").waitFor();
  await client.connect(
    new StdioClientTransport({
      ...launch,
      env: { POSTLY_DIR: dir, OPENAI_API_KEY: "" },
    }),
  );
  const ping = await client.callTool({
    name: "connection_status",
    arguments: {},
  });
  assert.deepEqual(JSON.parse(ping.content[0].text), {
    server: "postly",
    status: "ok",
    channelCount: 0,
  });
  console.log(
    "MCP connection prompt, JSON copy, fallback and stdio probe passed",
  );
  const pending = await client.callTool({ name: "list_briefs", arguments: {} });
  const [b] = JSON.parse(pending.content[0].text);
  assert.equal(b.times.length, 3);
  const result = await client.callTool({
    name: "complete_brief",
    arguments: {
      id: b.id,
      items: b.times.map((_, i) => ({
        text: "Bài số " + i,
        imagePrompt: "Ảnh số " + i,
      })),
    },
  });
  assert.ok(!result.isError);
  await page.locator(".review").first().click();
  assert.equal(
    await page.locator("dialog textarea").first().inputValue(),
    "Bài số 0",
  );
  await click("Đóng");
  await page.setViewportSize({ width: 1300, height: 900 });
  await click("Thêm kênh");
  await click("Trang và kênh khác");
  await page.screenshot({ path: ".data/connect.png" });
  await page.locator(".oauthAlternative summary").click();
  await click("Cấu hình OAuth");
  await page.locator("dialog [name=id]").fill("123456");
  await page.locator("dialog [name=appSecret]").fill("test-app-secret");
  await click("Lưu cấu hình");
  await page.getByText("Đã cấu hình ứng dụng", { exact: true }).waitFor();
  await page.route("https://www.facebook.com/**", async (route) => {
    const url = new URL(route.request().url());
    const callback = new URL(url.searchParams.get("redirect_uri"));
    callback.searchParams.set("code", "fake-code");
    callback.searchParams.set("state", url.searchParams.get("state"));
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  await click("Đăng nhập bằng Facebook");
  await page.locator(".choice").first().click();
  await click("Kết nối 1 kênh");
  await page.locator(".account").waitFor();
  await click("Đăng nhập lại");
  await page.locator(".choice").first().click();
  await click("Kết nối 1 kênh");
  await page.locator(".pickAccounts").waitFor({ state: "detached" });
  assert.equal(await page.locator(".account").count(), 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".data/oauth-mobile.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.setViewportSize({ width: 1300, height: 900 });
  assert.ok(
    !JSON.stringify(
      await (
        await page.request.get("http://127.0.0.1:" + port + "/api/state?demo=0")
      ).json(),
    ).includes("secret"),
  );
  await page.screenshot({ path: ".data/account.png", fullPage: true });
  await click("Gỡ kênh");
  await page.locator(".account").waitFor({ state: "detached" });
  await click("Trang và kênh khác");
  assert.equal(await page.locator(".netGrid").getByText("Webhook").count(), 0);
  await page.route("https://oauth.zaloapp.com/**", async (route) => {
    const url = new URL(route.request().url());
    const callback = new URL(url.searchParams.get("redirect_uri"));
    callback.searchParams.set("code", "fake-zalo-code");
    callback.searchParams.set("state", url.searchParams.get("state"));
    callback.searchParams.set("oa_id", "987654");
    await route.fulfill({ status: 302, headers: { location: callback.href } });
  });
  await page.locator(".netGrid button").filter({ hasText: "Zalo OA" }).click();
  await page.locator(".oauthAlternative summary").click();
  await click("Thiết lập Zalo");
  await page.locator("[name=id]").fill("123456");
  await page.locator("[name=appSecret]").fill("test-zalo-secret");
  await click("Lưu và đăng nhập");
  await page.locator(".choice").getByText("OA thử nghiệm").waitFor();
  await click("Kết nối 1 kênh");
  await page
    .locator(".account")
    .getByText("OA thử nghiệm", { exact: true })
    .waitFor();
  await click("Trang và kênh khác");
  await page.locator(".netGrid button").filter({ hasText: "Zalo OA" }).click();
  await page.locator(".oauthAlternative summary").click();
  await click("Đăng nhập bằng Zalo");
  await page.locator(".choice").getByText("OA thử nghiệm").waitFor();
  await page.locator(".pickAccounts").getByText("Hủy").click();
  await page.locator(".pickAccounts").waitFor({ state: "detached" });
  assert.equal(await page.locator(".account").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Campaign UI → MCP → draft review, Facebook and Zalo OA login passed",
  );
} finally {
  await client.close();
  await browser?.close();
  if (web.exitCode === null) {
    const stopped = once(web, "exit");
    web.kill();
    await stopped;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
