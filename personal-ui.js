// Personal account controls are restricted to the owner's profile and post editor.
import { ensure, BrowserIssue } from "./browser-ui.js";
import {
  profileEvidence,
  verifyPreview,
  choosePrivate,
  verifyPrivate,
  observeQueryError,
} from "./facebook-personal.js";

const sites = {
  "Facebook cá nhân": "https://www.facebook.com",
  "Instagram cá nhân": "https://www.instagram.com",
  "TikTok cá nhân": "https://www.tiktok.com",
  "Zalo cá nhân": "https://chat.zalo.me",
};
const fb = "Facebook cá nhân",
  ig = "Instagram cá nhân",
  tt = "TikTok cá nhân",
  zalo = "Zalo cá nhân";

export function personalHome(platform, target) {
  const origin = sites[platform];
  if (!target && platform === tt) return origin + "/login";
  if (!target || platform === zalo) return origin + "/";
  if (platform === fb) return origin + "/me/";
  ensure(/^[\w.]{1,64}$/.test(target), "Tên tài khoản không hợp lệ.");
  return (
    origin +
    (platform === tt ? "/@" : "/") +
    target +
    (platform === ig ? "/" : "")
  );
}

function sameSite(page, platform) {
  const url = new URL(page.url());
  return (
    url.origin === sites[platform] &&
    !/^\/(login|accounts\/login|checkpoint|challenge|auth)(\/|$)/i.test(
      url.pathname,
    )
  );
}
export async function personalPage(context, platform, loginTab) {
  const tabs = context.pages().filter((p) => sameSite(p, platform));
  ensure(
    tabs.length,
    "Không thấy trang " +
      platform +
      " đã đăng nhập. Hoàn tất đăng nhập và mở hồ sơ trong cửa sổ Postly.",
  );
  if (tabs.length === 1) return tabs[0];
  // Opera GX can restore a previous session alongside the new login tab.
  // Prefer the selected tab, or the login tab if visibility is ambiguous.
  const active = await Promise.all(
    tabs.map((tab) =>
      tab
        .evaluate(() => document.visibilityState === "visible")
        .catch(() => false),
    ),
  );
  const visible = tabs.filter((_, i) => active[i]);
  if (visible.length !== 1 && tabs.includes(loginTab)) return loginTab;
  ensure(
    visible.length === 1,
    "Có nhiều tab " +
      platform +
      ". Giữ một tab hồ sơ của bạn ở phía trước và đóng các tab trùng trong cửa sổ Postly.",
  );
  return visible[0];
}

async function zaloAccount(page) {
  // Do not inspect message lists, conversation text or contact names.
  const avatar = page
    .locator(
      '#avatar-user, #user-avatar, .nav__avatar, [data-id="user-avatar"], [data-translate-title="STR_PROFILE"], .leftbar-tab .avatar',
    )
    .filter({ visible: true })
    .first();
  const error =
    "Mở Zalo Web, đăng nhập rồi bấm ảnh đại diện của bạn ở góc trái để hiện tên tài khoản.";
  await avatar.waitFor({ timeout: 12000 }).catch(() => {
    throw new BrowserIssue(error);
  });
  const menu = page
    .locator(
      '.user-menu__name,.user-menu .name,.user-profile__name,.account-info__name,.profile-info__name,#account-menu .name,[data-id="profile-name"],.popover .user-name,.user-menu .user-name',
    )
    .filter({ visible: true })
    .first();
  const read = async () =>
    avatar.evaluate((el) => {
      const img = el.querySelector("img");
      return [
        el.getAttribute("data-name"),
        img?.alt,
        el.title,
        el.getAttribute("aria-label"),
      ]
        .find(
          (s) =>
            s &&
            !/^(zalo|avatar|ảnh đại diện|cá nhân|tài khoản|thông tin tài khoản|profile|my account|user avatar)$/i.test(
              s.trim(),
            ),
        )
        ?.trim();
    });
  let name = await read();
  if (!name && !(await menu.isVisible())) {
    await avatar.click();
    await menu.waitFor({ timeout: 3000 }).catch(() => {});
  }
  if (await menu.isVisible()) name = (await menu.innerText()).trim();
  ensure(name && name.length <= 100 && !/[\r\n]/.test(name), error);
  return { name, target: name };
}

function profileId(page, platform) {
  const u = new URL(page.url());
  ensure(sameSite(page, platform), "Cần đăng nhập lại đúng tài khoản.");
  if (platform === fb && u.pathname === "/profile.php") {
    const id = u.searchParams.get("id");
    if (/^\d+$/.test(id || "")) return id;
  }
  const match = u.pathname.match(
    platform === tt ? /^\/@([\w.]{1,64})\/?$/ : /^\/([\w.]{1,100})\/?$/,
  );
  ensure(
    match &&
      !/^(me|home|profile\.php|login|explore|accounts|messages|direct|settings|create|business|groups|pages|friends|reels|notifications)$/i.test(
        match[1],
      ),
    "Hãy mở trang cá nhân của chính bạn rồi thử lại.",
  );
  return match[1].toLowerCase();
}
function profileName(value) {
  const name = value
    ?.split(/\r?\n/)[0]
    ?.replace(/[\u200b-\u200f\u2066-\u2069]/g, "")
    .trim();
  if (
    !name ||
    name.length > 100 ||
    /^(facebook|profile|trang cá nhân|home|trang chủ|đăng nhập|log in|thông báo|notifications|bảng feed|news feed|bài viết|posts|chỉnh sửa trang cá nhân|edit profile)$/i.test(
      name,
    )
  )
    return "";
  return name;
}

// Some Facebook layouts place the profile heading above the main landmark.
// Only consider profile controls and headings, never post or message text.
const profileLabel = (target) =>
  /^\d+$/.test(target) ? "ID " + target : "@" + target;
async function facebookName(page, target, edit) {
  const until = Date.now() + 1800;
  do {
    const raw = await page
      .locator('h1,[role="heading"][aria-level="1"]')
      .filter({ visible: true })
      .evaluateAll((nodes) =>
        nodes
          .filter(
            (el) =>
              !el.closest(
                'aside,nav,article,[role="navigation"],[role="article"],[role="feed"],[role="dialog"],[role="complementary"]',
              ),
          )
          .map((el) => el.innerText || el.getAttribute("aria-label")),
      );
    const names = [...new Set(raw.map(profileName).filter(Boolean))];
    const title = (await page.title()).replace(/^\(\d+\)\s*/, "").trim();
    const titleName = profileName(
      title.match(/^(.+?)\s+[|·\-–]\s+Facebook$/i)?.[1],
    );
    ensure(
      profileId(page, fb) === target,
      "Trang đã thay đổi khi kiểm tra. Mở lại hồ sơ của bạn rồi thử lại.",
    );
    if (titleName && names.includes(titleName)) return titleName;
    if (names.length === 1) return names[0];
    if (!names.length && titleName) return titleName;
    const nearby = await edit.evaluate((button) => {
      const skip =
        'nav,aside,article,[role="navigation"],[role="article"],[role="feed"],[role="dialog"],[role="complementary"]';
      let area = button.parentElement;
      for (
        let i = 0;
        area && i < 14 && !area.matches('body,main,[role="main"]');
        i++, area = area.parentElement
      ) {
        if (area.querySelector('article,[role="feed"],[role="article"]')) break;
        const labels = [
          ...area.querySelectorAll('h2,[role="heading"][aria-level="2"]'),
        ]
          .filter((el) => el.getClientRects().length && !el.closest(skip))
          .map((el) => el.innerText?.trim())
          .filter(Boolean);
        if (labels.length === 1) return labels[0];
      }
      return "";
    });
    const local = profileName(nearby);
    if (
      local &&
      !/^(giới thiệu|ảnh|bạn bè|about|friends|photos|chi tiết|details|tin|stories)$/i.test(
        local,
      )
    )
      return local;
    await page.waitForTimeout(250);
  } while (Date.now() < until);
  return profileLabel(target);
}

export async function identifyPersonal(page, platform, expected) {
  ensure(
    sameSite(page, platform),
    "Phiên chưa đăng nhập. Hãy mở lại đúng tài khoản.",
  );
  let info;
  if (platform === zalo) info = await zaloAccount(page);
  else {
    const edit = page
      .locator('button, a, [role="button"], [role="link"]')
      .filter({
        hasText: /^(chỉnh sửa (trang cá nhân|hồ sơ)|sửa hồ sơ|edit profile)$/i,
      })
      .or(
        page.locator(
          platform === ig
            ? 'a[href^="/accounts/edit"]'
            : platform === tt
              ? '[data-e2e="edit-profile-entrance"]'
              : '[aria-label="Edit profile"],[aria-label="Chỉnh sửa trang cá nhân"]',
        ),
      )
      .filter({ visible: true })
      .first();
    await edit.waitFor({ timeout: 10000 }).catch(() => {
      throw new BrowserIssue(
        "Mở Hồ sơ của chính bạn, nơi có nút Chỉnh sửa trang cá nhân hoặc Sửa hồ sơ. Sau đó thử lại.",
      );
    });
    const target = profileId(page, platform);
    if (platform === fb) {
      ensure(
        !(await page
          .getByText(/^(manage page|quản lý trang|chỉnh sửa trang|edit page)$/i)
          .first()
          .isVisible()),
        "Hãy chuyển từ Trang sang Facebook cá nhân.",
      );
      const name =
        expected?.name === profileLabel(target)
          ? expected.name
          : await facebookName(page, target, edit);
      ensure(
        (await edit.isVisible()) && profileId(page, fb) === target,
        "Hồ sơ đang thay đổi. Hãy mở lại trang cá nhân và thử lại.",
      );
      info = { target, name };
    } else info = { target, name: "@" + target };
  }
  ensure(
    !expected ||
      (expected.target === info.target && expected.name === info.name),
    "Tài khoản đang mở khác hồ sơ đã chọn. Đăng nhập lại đúng tài khoản.",
  );
  return info;
}

async function typeText(box, text) {
  await box.waitFor({ state: "visible" });
  const read = () =>
    box.evaluate((el) =>
      (el.value ?? el.innerText).trim().replace(/\s+/g, " "),
    );
  ensure(!(await read()), "Trình soạn đã có bản nháp. Vui lòng kiểm tra.");
  await box.fill(text);
  await box.blur();
  const verify = async () =>
    ensure(
      (await read()) === text.replace(/\s+/g, " "),
      "Nội dung trên trang khác bản nháp.",
    );
  await verify();
  return verify;
}
async function upload(page, scope, bytes, picker) {
  const inputs = scope.locator(
    'input[type="file"][accept*="image"],input[type="file"][accept*="jpg"],input[type="file"][accept*="jpeg"]',
  );
  const file = {
    name: "postly.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from(bytes),
  };
  if ((await inputs.count()) === 1) await inputs.setInputFiles(file);
  else {
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      picker.click(),
    ]);
    await chooser.setFiles(file);
  }
  await scope
    .locator('img[src^="blob:"],img[src^="data:image/jpeg"],canvas')
    .filter({ visible: true })
    .first()
    .waitFor({ timeout: 18000 });
}
async function facebookEditor(page, account, post, bytes) {
  const open = page
    .getByText(
      /^(bạn đang nghĩ gì|.*ơi,? bạn đang nghĩ gì|what['’]s on your mind)/i,
    )
    .filter({ visible: true })
    .first();
  await open.waitFor();
  ensure(profileId(page, fb) === account.target, "Hồ sơ Facebook đã thay đổi.");
  const evidence = await profileEvidence(page);
  await open.click();
  // The same modal changes its title to "Chọn đối tượng" during audience selection.
  const dialog = page.getByRole("dialog").filter({ visible: true });
  await dialog
    .filter({ hasText: /tạo bài viết|create post/i })
    .waitFor({ state: "visible" });
  const professional = () =>
    sameSite(page, fb) &&
    /^\/post\/create\/?$/.test(new URL(page.url()).pathname);
  const owner = dialog.getByText(account.name, { exact: true }).first();
  const verifyAuthor = async () => {
    if (professional()) return verifyPreview(dialog, evidence);
    ensure(
      profileId(page, fb) === account.target,
      "Không xác minh được người đăng.",
    );
    if (account.name !== profileLabel(account.target)) {
      await owner.waitFor({ state: "visible", timeout: 5000 });
      return;
    }
    const allowed = /^\d+$/.test(account.target)
      ? ["/" + account.target, "/profile.php?id=" + account.target]
      : ["/" + account.target];
    const links = dialog.locator("a[href]").filter({ visible: true });
    const matches = await links.evaluateAll(
      (nodes, paths) =>
        nodes.some((el) => {
          if (el.closest('[contenteditable="true"]')) return false;
          const url = new URL(el.href);
          if (url.origin !== location.origin) return false;
          const path =
            url.pathname === "/profile.php"
              ? url.pathname + "?id=" + url.searchParams.get("id")
              : url.pathname.replace(/\/$/, "").toLowerCase();
          return paths.includes(path);
        }),
      allowed,
    );
    ensure(
      matches,
      "Chưa đối chiếu được người đăng trong trình soạn. Hãy kiểm tra và đăng thủ công.",
    );
  };
  await verifyAuthor();
  if (post.facebookOnlyMe) {
    ensure(
      professional(),
      "Trình soạn này chưa hỗ trợ xác minh Chỉ mình tôi. Đã dừng.",
    );
    await choosePrivate(dialog);
    await verifyPrivate(dialog);
  }
  const verify = await typeText(
    dialog
      .locator(
        '[contenteditable="true"][role="textbox"],[contenteditable="true"][data-lexical-editor="true"]',
      )
      .filter({ visible: true }),
    post.text,
  );
  if (bytes)
    await upload(
      page,
      dialog,
      bytes,
      dialog.getByRole("button", { name: /^(ảnh\/video|photo\/video)$/i }),
    );
  const recheck = async () => {
    await verify();
    await verifyAuthor();
    if (post.facebookOnlyMe) {
      ensure(professional(), "Đã chuyển khỏi trình soạn riêng tư.");
      await verifyPrivate(dialog);
    }
  };
  await recheck();
  return {
    recheck,
    submit: dialog.getByRole("button", { name: /^(đăng|post)$/i }),
    receipt:
      /^(đã đăng bài viết|bài viết (của bạn )?đã được đăng|your post (was|has been) published|post published)/i,
  };
}
async function instagramEditor(page, account, post, bytes) {
  const open = page
    .locator(
      'svg[aria-label="New post"],svg[aria-label="Bài viết mới"],svg[aria-label="Create"],svg[aria-label="Tạo"]',
    )
    .or(page.getByText(/^(create|tạo)$/i))
    .filter({ visible: true })
    .first();
  await open.click();
  const dialog = page.getByRole("dialog").filter({ visible: true });
  const option = page
    .getByText(/^(post|bài viết)$/i)
    .filter({ visible: true })
    .first();
  await Promise.race([option.waitFor(), dialog.first().waitFor()]);
  if (!(await dialog.count())) await option.click();
  await dialog.waitFor();
  await upload(
    page,
    dialog,
    bytes,
    dialog.getByText(/^(chọn từ máy tính|select from computer)$/i),
  );
  const caption = dialog
    .locator(
      'textarea[aria-label*="caption" i],textarea[aria-label*="chú thích" i],[contenteditable="true"][role="textbox"],textarea[placeholder*="caption" i],textarea[placeholder*="chú thích" i]',
    )
    .filter({ visible: true });
  const next = dialog.getByRole("button", { name: /^(next|tiếp|tiếp theo)$/i });
  for (let i = 0; i < 2; i++) {
    await Promise.race([next.waitFor(), caption.waitFor()]);
    if (await caption.isVisible()) break;
    await next.click();
  }
  const verify = await typeText(caption, post.text);
  await verify();
  ensure(
    sameSite(page, ig) &&
      (await dialog
        .getByText(account.target, { exact: true })
        .first()
        .isVisible()),
    "Không xác nhận được tên Instagram trong trình soạn.",
  );
  return {
    submit: dialog.getByRole("button", { name: /^(share|chia sẻ)$/i }),
    receipt:
      /^(your post has been shared|post shared|bài viết của bạn đã được chia sẻ|đã chia sẻ bài viết)/i,
  };
}

export async function personalComposer(page, account, post, bytes, publish) {
  const platform = account.platform;
  if (platform === tt) {
    await page.goto("https://www.tiktok.com/tiktokstudio/upload", {
      waitUntil: "domcontentloaded",
    });
    ensure(sameSite(page, tt), "Hãy kiểm tra phiên TikTok.");
    return "Đã mở TikTok Studio. Dùng ứng dụng TikTok nếu đăng ảnh.";
  }
  if (platform === zalo)
    return "Đã mở Zalo Web. Đăng Nhật ký bằng ứng dụng Zalo.";
  const { submit, receipt, recheck } =
    platform === fb
      ? await facebookEditor(page, account, post, bytes)
      : await instagramEditor(page, account, post, bytes);
  if (!publish) {
    if (post.facebookOnlyMe)
      return "Đã điền bản nháp với Chỉ mình tôi. Kiểm tra lại trước khi đăng.";
    return "Đã điền bản nháp. Kiểm tra đối tượng xem và hoàn tất trong cửa sổ mới.";
  }
  const cross = page
    .getByRole("dialog")
    .locator(
      '[role="switch"][aria-checked="true"],[role="checkbox"][aria-checked="true"],input[type=checkbox]:checked',
    )
    .filter({ visible: true });
  ensure(
    !(await cross.count()),
    "Trình soạn có tùy chọn đang bật. Hãy kiểm tra chia sẻ chéo và hoàn tất thủ công.",
  );
  const success = page.getByText(receipt).filter({ visible: true }).first();
  ensure(
    !(await success.isVisible()) && sameSite(page, platform),
    "Không xác nhận được trạng thái trình soạn.",
  );
  const queryError = page
    .getByText(
      /^(Lỗi thực hiện truy vấn|Error performing query)\.?(\s*(Đóng góp ý kiến|Give feedback))?$/i,
    )
    .filter({ visible: true })
    .first();
  ensure(
    !(await queryError.isVisible()),
    "Trình soạn đang báo lỗi truy vấn. Chưa gửi bài.",
  );
  await submit.click({ trial: true, timeout: 8000 });
  await recheck?.();
  const diagnostic = platform === fb ? observeQueryError(page) : null;
  try {
    await submit.click({ timeout: 15000 });
    await success.or(queryError).first().waitFor({ timeout: 22000 });
  } catch {
    throw new BrowserIssue(
      "Chưa thấy xác nhận đăng. Kiểm tra trang cá nhân trước khi thao tác lại.",
    );
  } finally {
    diagnostic?.stop();
  }
  if (await queryError.isVisible()) {
    const code = await diagnostic?.code();
    throw new BrowserIssue(
      (platform === fb ? "Facebook" : "Instagram") +
        " báo lỗi truy vấn" +
        (code ? " (" + code + ")" : "") +
        ". Kiểm tra trang cá nhân trước khi thử lại. Postly không tự gửi lại.",
    );
  }
  ensure(
    await success.isVisible(),
    "Chưa thấy xác nhận đăng. Kiểm tra trang cá nhân trước khi thao tác lại.",
  );
  return { status: "published", message: "Nền tảng đã xác nhận đăng bài." };
}
