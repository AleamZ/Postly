import { ensure, BrowserIssue } from "./browser-ui.js";
import { identifyPersonal } from "./personal-ui.js";

const origin = "https://www.facebook.com";
const errorPrivacy =
  "Chưa xác nhận được Chỉ mình tôi trên Facebook di động. Đã dừng.";
const visible = (page, selector) =>
  page.locator(selector).filter({ visible: true });
const button = (page, label) =>
  visible(page, '[role=button][aria-label="' + label + '"]');
const onlyMe = "Chỉ mình tôi";
const specific = "Nhấn đúp để thay đổi đối tượng của bài viết cụ thể này";
const audience = (pg) =>
  visible(pg, '[role=button][aria-label*="' + specific + '"]');
const textMatches = (page, text) =>
  page.getByText(text, { exact: true }).filter({ visible: true });
const composerURL = (pg) =>
  new URL(pg.url()).origin === origin &&
  new URL(pg.url()).pathname === "/composer/";

export async function mobileProfile(page, account) {
  // Use fresh web resources for this tab only. Preserve the login and browser cache.
  const session = await page.context().newCDPSession(page);
  await session.send("Network.enable");
  await session.send("Network.setCacheDisabled", { cacheDisabled: true });
  ensure(
    /^[\w.]{1,100}$/.test(account.target) && !/^\.{1,2}$/.test(account.target),
    "Hồ sơ Facebook không hợp lệ.",
  );
  await page.goto(origin + "/" + account.target + "/", {
    waitUntil: "domcontentloaded",
  });
  const later = page
    .getByRole("dialog")
    .filter({ hasText: "Trải nghiệm Facebook thú vị hơn" })
    .getByText("Lúc khác", { exact: true });
  await identifyPersonal(page, account.platform, account);
  await visible(page, "h1").waitFor();
  await button(page, "Bạn đang nghĩ gì?").waitFor();
  if (await later.isVisible()) await later.tap();
}

async function readOwner(page) {
  const name = (await visible(page, "h1").innerText()).trim();
  const photo = visible(page, '[aria-label="Chỉnh sửa ảnh đại diện"] img');
  await photo.first().waitFor();
  const file = await photo.evaluateAll((imgs) => {
    const sources = imgs
      .filter((n) => n.width === n.height && n.width >= 48)
      .map((n) => new URL(n.currentSrc || n.src))
      .filter((url) => url.hostname !== "static.xx.fbcdn.net");
    return sources.length === 1 ? sources[0].pathname.split("/").pop() : "";
  });
  ensure(
    name && file.length > 12,
    "Chưa đọc được tên hoặc ảnh hồ sơ Facebook.",
  );
  return { name, file };
}

async function verifyOwner(page, owner) {
  const photo = visible(page, '[aria-label^="Ảnh đại diện của "] img');
  ensure(
    composerURL(page) &&
      (await textMatches(page, owner.name).isVisible()) &&
      (await photo.evaluateAll(
        (imgs, owner) =>
          imgs.filter(
            (img) =>
              img.closest("[aria-label]").getAttribute("aria-label") ===
                "Ảnh đại diện của " + owner.name &&
              new URL(img.currentSrc || img.src).pathname.split("/").pop() ===
                owner.file,
          ).length === 1,
        owner,
      )),
    "Tác giả trên Facebook di động không khớp hồ sơ.",
  );
}

async function selectPrivate(page, confirmOnly = false) {
  await audience(page).tap();
  await textMatches(page, "Ai có thể xem bài viết của bạn?").waitFor();
  ensure(new URL(page.url()).origin === origin, errorPrivacy);
  const radio = visible(page, '[role=radio][aria-label="Chỉ mình tôi"]');
  if (!(await radio.isVisible())) await button(page, "Xem tất cả").tap();
  await radio.waitFor();
  if (!confirmOnly && (await radio.getAttribute("aria-checked")) !== "true")
    await radio.tap();
  const defaults = visible(
    page,
    '[role=checkbox][aria-label="Đặt làm đối tượng mặc định."]',
  );
  ensure(
    (await radio.getAttribute("aria-checked")) === "true" &&
      (await visible(page, "[role=radio][aria-checked=true]").count()) === 1 &&
      (await defaults.getAttribute("aria-checked")) === "false",
    errorPrivacy,
  );
  await button(page, "Xong").tap();
  await audience(page).waitFor();
  await checkAudience(page);
}

async function checkAudience(page) {
  const target = audience(page);
  ensure(
    composerURL(page) &&
      (await target.getAttribute("aria-label")) === onlyMe + ". " + specific &&
      (await target.innerText()).split("\n").includes(onlyMe) &&
      !(await page
        .locator(
          "[role=switch][aria-checked=true],[role=checkbox][aria-checked=true],input[type=checkbox]:checked",
        )
        .count()) &&
      !(await visible(page, "[role=radio][aria-checked=true]").count()) &&
      !(await page.getByRole("dialog").filter({ visible: true }).count()) &&
      !(await page
        .getByText(/^(Công khai|Chia sẻ lên tin|Chia sẻ lên nhóm|Bạn bè)$/i)
        .filter({ visible: true })
        .count()),
    errorPrivacy,
  );
}

// The mobile timeline puts the byline, audience and text in separate siblings.
export async function verifyMobilePost(page, account, text) {
  await identifyPersonal(page, account.platform, account);
  const { name } = await readOwner(page);
  const hit = textMatches(page, text);
  await hit.first().waitFor({ timeout: 12000 });
  if ((await hit.count()) !== 1) return false;
  return hit.evaluate((el, name) => {
    const box = el.getBoundingClientRect();
    const labels = [...document.querySelectorAll("[aria-label]")]
      .filter((n) => {
        const r = n.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          r.top < box.top &&
          r.top >= box.top - 85 &&
          r.left < box.right
        );
      })
      .map((n) => n.getAttribute("aria-label"));
    return (
      labels.includes("Ảnh đại diện của " + name) &&
      labels.some((s) =>
        /^(Vừa xong|\d+ (giây|phút)( trước)?), Chỉ mình tôi$/i.test(s),
      )
    );
  }, name);
}

export async function publishMobilePrivate(page, account, post) {
  ensure(
    post.facebookOnlyMe === true &&
      post.autoPersonal === true &&
      !post.image &&
      account.platform === "Facebook cá nhân" &&
      post.channels?.length === 1 &&
      post.channels[0] === account.id,
    "Bài không phù hợp với trình soạn riêng tư.",
  );
  await identifyPersonal(page, account.platform, account);
  const owner = await readOwner(page);
  const open = button(page, "Bạn đang nghĩ gì?");
  await open.evaluate((el) => el.scrollIntoView({ block: "center" }));
  ensure(
    !(await textMatches(page, post.text).count()),
    "Đã thấy nội dung này trên trang cá nhân. Dừng để tránh đăng trùng.",
  );
  await open.tap();
  await audience(page).waitFor({ timeout: 20000 });
  await verifyOwner(page, owner);
  await selectPrivate(page);
  const box = visible(page, "[role=textbox][contenteditable=true]");
  ensure(
    !(await box.innerText()).trim(),
    "Đã có bản nháp trên Facebook. Chưa gửi bài.",
  );
  await box.tap();
  await page.keyboard.insertText(post.text);
  await selectPrivate(page, true);
  const submit = button(page, "Đăng");
  await submit.tap({ trial: true, timeout: 6000 });
  await verifyOwner(page, owner);
  await checkAudience(page);
  ensure(
    (await box.innerText()).trim() === post.text && (await submit.isEnabled()),
    "Nội dung hoặc nút Đăng đã thay đổi. Đã dừng.",
  );
  // Exactly one submission. Never fall back to another composer after the tap.
  try {
    await submit.tap({ timeout: 5000 });
    await page.waitForURL(
      (u) =>
        u.origin === origin &&
        u.pathname.toLowerCase() === "/" + account.target + "/",
      { timeout: 25000, waitUntil: "commit" },
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    if (await verifyMobilePost(page, account, post.text))
      return {
        status: "published",
        message: "Đã xác minh trên trang cá nhân Facebook · Chỉ mình tôi.",
      };
  } catch {
    /* The tap may have reached Facebook. Never retry it. */
  }
  throw new BrowserIssue(
    "Chưa xác minh được bài riêng tư sau khi gửi. Kiểm tra trang cá nhân trước khi thử lại. Postly không tự gửi lại.",
  );
}
