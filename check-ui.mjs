import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  page.setDefaultTimeout(5500);
  page.on("pageerror", (e) => console.log(e));
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text());
  });
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await page.screenshot({ path: ".data/desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: ".data/mobile.png" });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.screenshot({ path: ".data/laptop.png" });
  const click = (s) =>
    page.getByRole("button", { name: s, exact: true }).first().click();
  const close = () => click("Đóng");
  await click("Tạo bài viết");
  await page.locator("textarea").fill("UI test bài thử");
  await page.locator("dialog").getByText("Facebook").first().click();
  await click("Thư viện");
  await page.locator("dialog .gallery button").first().click();
  await click("Lưu nháp");
  await page.getByText("UI test bài thử", { exact: true }).click();
  page.on("dialog", (dialog) => dialog.accept());
  await click("Xóa khỏi Postly");
  await page.locator("dialog").waitFor({ state: "detached" });
  await page.getByLabel("Khoảng thời gian").selectOption("Tháng");
  assert.equal(await page.locator(".day").count(), 42);
  await page.getByTitle("Danh sách").click();
  await page.locator(".list .card").first().click();
  await close();
  await click("Tạo với AI");
  await page.locator("textarea").fill("Test");
  await close();
  await click("Tích hợp MCP");
  await close();
  await click("Thêm kênh");
  await click("Kết nối kênh thật");
  await click("Trang và kênh khác");
  await page
    .locator(".panel .chip")
    .filter({ hasText: "Zalo OA" })
    .first()
    .click();
  await page.locator(".oauthAlternative summary").click();
  await click("Thiết lập Zalo");
  await page.getByText("Thiết lập ứng dụng Zalo", { exact: true }).waitFor();
  assert.ok(
    (await page.locator(".callback code").textContent()).endsWith(
      "/oauth/callback/zalo",
    ),
  );
  await page.screenshot({ path: ".data/config.png", fullPage: true });
  assert.equal(await page.locator("[name=token]").count(), 0);
  console.log("UI smoke passed");
} finally {
  await browser.close();
}
