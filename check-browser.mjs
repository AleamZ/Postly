import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const dir = mkdtempSync(join(tmpdir(), "postly-browser-"));
const mode = (s) => writeFileSync(join(dir, "mode"), s);
mode("ok");
const port = "45178";
const root = "http://127.0.0.1:" + port;
const server = spawn(
  process.execPath,
  ["--import", "./fixtures/browser-mock.mjs", "server.js", "--prod"],
  {
    env: { ...process.env, POSTLY_DIR: dir, PORT: port, OPENAI_API_KEY: "" },
    windowsHide: true,
    stdio: ["ignore", "pipe", "inherit"],
  },
);
let browser;
try {
  await Promise.race([
    once(server.stdout, "data", { signal: AbortSignal.timeout(12000) }),
    once(server, "exit").then(() => {
      throw Error("Test server exited");
    }),
  ]);
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
  const page = await browser.newPage({
    viewport: { width: 1280, height: 880 },
  });
  page.setDefaultTimeout(13000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const state = async () =>
    await (await page.request.get(root + "/api/state?demo=0")).json();
  const api = async (endpoint, data, expected = 200) => {
    const res = await page.request.post(root + "/api/" + endpoint, { data });
    const json = await res.json();
    assert.equal(res.status(), expected, JSON.stringify(json));
    return json;
  };
  await page.goto(root + "/?channels=1");
  await page.locator(".browserConnect").waitFor();
  const { browsers } = await state();
  const picker = page.locator(".browserConnect select");
  const loginLink = page.locator(".browserConnect .launchAddress a");
  assert.equal(
    await loginLink.getAttribute("href"),
    "https://www.facebook.com/",
  );
  assert.equal(await picker.inputValue(), browsers.defaultBrowser);
  assert.ok(!JSON.stringify(browsers).includes(".exe"));
  await api(
    "browser",
    { step: "start", platform: "Facebook", browser: "unlisted" },
    400,
  );
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          window.copied = text;
        },
      },
    }),
  );
  await click("Sao chép liên kết đăng nhập");
  assert.equal(
    await page.evaluate(() => window.copied),
    await loginLink.getAttribute("href"),
  );
  await page.reload();
  await picker.waitFor();
  await page.screenshot({ path: ".data/browser-connect.png" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".data/browser-small.png", fullPage: true });
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await page.setViewportSize({ width: 1280, height: 880 });
  for (const opt of browsers.options) {
    await picker.selectOption(opt.id);
    await loginLink.click();
    await page.locator(".browserFlow").waitFor({ timeout: 32000 });
    assert.equal((await state()).browserPending.browser, opt.id);
    await click("Hủy kết nối");
    await page.locator(".browserFlow").waitFor({ state: "detached" });
    console.log(opt.label, "login link OK");
  }
  await click("Trang và kênh khác");
  for (const fb of [true, false]) {
    if (!fb)
      await page
        .locator(".netGrid button")
        .filter({ hasText: "Zalo OA" })
        .click();
    await click(fb ? "Mở Meta Business Suite" : "Mở Zalo OA Manager");
    await click("Tôi đã đăng nhập");
    await page.locator(".browserFlow input").waitFor();
    assert.equal(
      await page.locator(".browserFlow input").inputValue(),
      fb ? "Cà phê Facebook" : "Cà phê Zalo",
    );
    await click("Xác nhận kết nối");
    await page.locator(".browserFlow").waitFor({ state: "detached" });
  }
  const data = await state();
  const ids = data.channels.map((c) => c.id);
  assert.equal(ids.length, 2);
  assert.ok(!JSON.stringify(data.logins).includes(dir));
  for (const id of ids) assert.equal((await api("check", { id })).ok, true);
  console.log("Connected both profiles, closed and reopened Chromium");
  const image = (
    await api("upload", {
      demo: false,
      data: readFileSync("public/sample/0.jpg").toString("base64"),
    })
  ).image;
  const post = { channels: ids, text: "Ưu đãi\nMừng khai trương", image };
  const planned = await api("posts", {
    action: "scheduled",
    demo: false,
    post: { ...post, time: "2099-12-30T11:00" },
  });
  assert.equal(planned.status, "scheduled");
  await api("disconnect", { id: ids[0] }, 400);
  await api("delete", { id: planned.id, demo: false });
  await api(
    "posts",
    {
      action: "now",
      demo: false,
      post: { ...post, image: "https://example.com/x.jpg" },
    },
    400,
  );
  await api(
    "posts",
    { action: "now", demo: false, post: { ...post, image: "" } },
    400,
  );
  const send = async (channels = ids, autoPersonal = false) => {
    const created = await api("posts", {
      action: "now",
      demo: false,
      post: { ...post, channels, autoPersonal },
    });
    for (let i = 0; i < 180; i++) {
      const p = (await state()).posts.find((p) => p.id === created.id);
      if (!["scheduled", "sending"].includes(p.status)) return p;
      await delay(500);
    }
    throw Error("queue timeout");
  };
  const p = await send();
  console.log(p.results);
  assert.equal(p.status, "published");
  mode("wrong");
  const wrong = await send([ids[1]]);
  assert.match(wrong.results[ids[1]].message, /Tên kênh/);
  mode("crosspost");
  const cross = await send([ids[0]]);
  assert.match(cross.results[ids[0]].message, /duy nhất/);
  mode("expired");
  assert.equal((await api("check", { id: ids[0] })).ok, false);
  mode("ok");
  await page.locator(".account").first().getByText("Đăng nhập lại").click();
  await click("Tôi đã đăng nhập");
  await click("Xác nhận kết nối");
  await page.locator(".browserFlow").waitFor({ state: "detached" });
  assert.deepEqual(
    (await state()).channels.map((c) => c.id),
    ids,
  );
  const other = browsers.options.find(
    (opt) => opt.id !== browsers.defaultBrowser,
  );
  if (other) {
    const account = page.locator(".account").first();
    await account.locator("select").selectOption(other.id);
    await account.locator(".launchAddress a").click();
    await click("Hủy kết nối");
    await page.locator(".browserFlow").waitFor({ state: "detached" });
    assert.equal(
      (await state()).logins[ids[0]].browser,
      browsers.defaultBrowser,
    );
    assert.equal((await api("check", { id: ids[0] })).ok, true);
    await account.locator("select").selectOption(other.id);
    await account.getByText("Đăng nhập lại").click();
    await click("Tôi đã đăng nhập");
    await click("Xác nhận kết nối");
    await page.locator(".browserFlow").waitFor({ state: "detached" });
    await page.reload();
    assert.equal(await account.locator("select").inputValue(), other.id);
    assert.equal((await state()).logins[ids[0]].browser, other.id);
    assert.equal((await api("check", { id: ids[0] })).ok, true);
    assert.equal(readdirSync(join(dir, "browser-profiles")).length, 2);
    await click("Trang và kênh khác");
    await page
      .locator(".netGrid button")
      .filter({ hasText: "Zalo OA" })
      .click();
    console.log("Switching browsers, cancel, verify and reuse passed");
  }
  await click("Mở Zalo OA Manager");
  await click("Hủy kết nối");
  await page.locator(".browserFlow").waitFor({ state: "detached" });
  for (const id of ids) await api("disconnect", { id });
  await page.reload();
  mode("no-name");
  await click("Đăng nhập Facebook cá nhân");
  await click("Tôi đã đăng nhập");
  assert.equal(
    await page.locator(".browserFlow input").inputValue(),
    "@lan.test",
  );
  await click("Xác nhận kết nối");
  await page.locator(".browserFlow").waitFor({ state: "detached" });
  const fallback = (await state()).channels.find((c) => c.name === "@lan.test");
  assert.equal((await api("check", { id: fallback.id })).ok, true);
  const blocked = await send([fallback.id], true);
  assert.equal(blocked.status, "manual");
  assert.match(blocked.results[fallback.id].message, /đối chiếu/);
  await api("delete", { id: blocked.id, demo: false });
  await api("disconnect", { id: fallback.id });
  await page.reload();
  for (const [platform, name] of [
    ["Facebook", "Lan Facebook"],
    ["Zalo", "Lan Zalo"],
    ["Instagram", "@lan_ig"],
    ["TikTok", "@lan_tt"],
  ]) {
    mode(platform === "Facebook" ? "heading" : "ok");
    await click(platform + " cá nhân");
    await click("Đăng nhập " + platform + " cá nhân");
    await click("Tôi đã đăng nhập");
    await page.locator(".browserFlow input").waitFor();
    assert.equal(await page.locator(".browserFlow input").inputValue(), name);
    assert.equal(await page.locator(".browserFlow input").isEditable(), false);
    await click("Xác nhận kết nối");
    await page.locator(".browserFlow").waitFor({ state: "detached" });
  }
  const individual = (await state()).channels.map((c) => c.id);
  assert.equal(individual.length, 4);
  console.log("Connected four personal profiles");
  mode("title");
  assert.equal((await api("check", { id: individual[0] })).ok, true);
  mode("no-name");
  assert.match((await api("check", { id: individual[0] })).note, /khác hồ sơ/);
  mode("ok");
  for (const id of individual)
    assert.equal((await api("check", { id })).ok, true);
  await api(
    "posts",
    {
      action: "now",
      demo: false,
      post: { ...post, channels: individual, image: "" },
    },
    400,
  );
  const scheduled = await send(individual, true);
  console.log("Mixed personal queue", scheduled.results);
  assert.equal(scheduled.status, "manual");
  assert.deepEqual(
    individual.map((id) => scheduled.results[id].status),
    ["published", "manual", "published", "manual"],
  );
  await api(
    "confirm-personal",
    { id: scheduled.id, channel: individual[0] },
    400,
  );
  await page.reload();
  await page.locator(".pendingPosts").click();
  await page.locator(".list .card").first().click();
  assert.equal(await page.locator(".manualCard").count(), 2);
  await page.screenshot({ path: ".data/review-personal.png" });
  await page.getByText("Tôi đã đăng", { exact: true }).first().click();
  await page.locator(".manualCard").nth(1).waitFor({ state: "detached" });
  await click("Tôi đã đăng");
  await page.locator(".manualCard").waitFor({ state: "detached" });
  assert.equal(
    (await state()).posts.find((p) => p.id === scheduled.id).status,
    "published",
  );
  await click("Đóng");
  const review = await send(individual);
  assert.ok(Object.values(review.results).every((r) => r.status === "manual"));
  for (const channel of individual) {
    const input = { id: review.id, channel };
    const result = await api("open-personal", input);
    assert.match(result.message, /^Đã (mở|điền)/);
    assert.equal((await state()).openEditors[channel], review.id);
    await api("close-personal", input);
  }
  assert.ok(
    Object.values(
      (await state()).posts.find((p) => p.id === review.id).results,
    ).every((r) => r.status === "manual"),
  );
  mode("mismatch");
  const unexpected = await send([individual[0], individual[2]], true);
  assert.ok(
    Object.values(unexpected.results).every(
      (r) => r.status === "manual" && /khác hồ sơ/.test(r.message),
    ),
  );
  mode("ok");
  for (const id of individual) await api("disconnect", { id });
  console.log(
    "Personal review, confirmation, account mismatch and mixed publishing passed",
  );
  assert.equal(readdirSync(join(dir, "browser-profiles")).length, 0);
  assert.deepEqual(errors, []);
  console.log(
    "Isolated browser queue, wrong OA, cross-post, expired session, reconnect, cancel and cleanup passed",
  );
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exit = once(server, "exit");
    server.kill();
    await exit;
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
