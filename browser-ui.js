import sharp from "sharp";

export class BrowserIssue extends Error {}
export function ensure(ok, message) {
  if (!ok) throw new BrowserIssue(message);
}

const meta = "https://business.facebook.com";
const zalo = "https://oa.zalo.me";
const articles = zalo + "/manage/content/article/";
const createFB = /^(create post|tạo bài viết|tạo bài viết mới)$/i;
const createOA =
  /^(soạn bài viết mới|tạo bài viết|soạn bài viết|tạo bài viết mới)$/i;

export function manager(platform, target) {
  if (platform === "Facebook")
    return meta + "/latest/home" + (target ? "?asset_id=" + target : "");
  return target ? articles : zalo + "/manage/oa";
}

function managerURL(page, platform) {
  const url = new URL(page.url());
  const fb = platform === "Facebook";
  return (
    url.origin === (fb ? meta : zalo) &&
    url.pathname.startsWith(fb ? "/latest/" : "/manage/")
  );
}

export function selectedPage(context, platform) {
  let pages = context.pages().filter((p) => managerURL(p, platform));
  if (platform === "Zalo OA" && pages.length > 1)
    pages = pages.filter(
      (p) => !/^\/manage\/oa\/?$/.test(new URL(p.url()).pathname),
    );
  ensure(
    pages.length === 1,
    "Mở đúng một trang quản lý, đăng nhập và chọn kênh trong cửa sổ vừa mở.",
  );
  return pages[0];
}

// Look only at the management UI. Never read login forms or export browser storage.
async function names(page, fb) {
  const roots = fb
    ? 'nav,header,[role="navigation"],[role="banner"],[role="combobox"],[aria-haspopup="menu"],[aria-haspopup="listbox"],h1,h2'
    : 'header,[role="banner"],[class*="header" i],[class*="navbar" i],[class*="oa-name" i],[class*="oa_name" i],[class*="oaName" i],[class*="account-name" i]';
  return page.locator(roots).evaluateAll((elements) => {
    const result = new Map();
    for (const root of elements) {
      for (const el of [
        root,
        ...root.querySelectorAll("span,b,strong,a,div,h1,h2,h3,img"),
      ]) {
        if (
          !el.getClientRects().length ||
          el.closest(
            '[role="menu"],[role="listbox"],[role="dialog"],[role="option"],[contenteditable=true]',
          )
        )
          continue;
        if (getComputedStyle(el).visibility === "hidden") continue;
        const label = (el.innerText || el.alt || el.title || "").trim();
        if (
          !label ||
          label.length > 100 ||
          /[\r\n]/.test(label) ||
          /^(trang chủ|tạo bài viết|home|facebook|zalo|meta business suite|nội dung|danh sách bài viết|soạn bài viết mới|bài viết|quản lý|official account|trợ giúp|cài đặt|zalo official account|thông báo)$/i.test(
            label,
          )
        )
          continue;
        const rank = /oa[-_ ]?name|page[-_ ]?name|account[-_ ]?name/i.test(
          String(el.className),
        )
          ? 3
          : el.closest("h1,h2,[role=combobox],[aria-haspopup=listbox]")
            ? 2
            : el.tagName === "IMG" || el.closest("[aria-haspopup=menu]")
              ? 1
              : 0;
        result.set(label, Math.max(rank, result.get(label) || 0));
      }
    }
    return [...result.entries()].sort((a, b) => b[1] - a[1]);
  });
}

async function oaId(page) {
  const url = new URL(page.url());
  const id = url.searchParams.get("oa_id") || url.searchParams.get("oaid");
  if (/^\d+$/.test(id || "")) return id;
  const ids = await page
    .locator(
      'header [data-oa-id],[role="banner"] [data-oa-id],header a[href^="https://zalo.me/"]',
    )
    .filter({ visible: true })
    .evaluateAll((els) =>
      els
        .map(
          (el) =>
            el.getAttribute("data-oa-id") ||
            el.href?.match(/^https:\/\/zalo\.me\/(\d+)\/?$/)?.[1],
        )
        .filter((v) => /^\d+$/.test(v)),
    );
  return new Set(ids).size === 1 ? ids[0] : null;
}
function button(scope, pattern) {
  return scope
    .getByRole("button", { name: pattern })
    .or(scope.getByRole("link", { name: pattern }))
    .or(scope.getByText(pattern).filter({ visible: true }))
    .first();
}

export async function identify(page, platform, expected) {
  const fb = platform === "Facebook";
  const error =
    "Chưa nhận diện được kênh. Hãy đăng nhập lại, chọn đúng kênh và mở " +
    (fb ? "Trang chủ Meta Business Suite." : "Nội dung → Danh sách bài viết.");
  ensure(managerURL(page, platform), error);
  if (
    !fb &&
    !new URL(page.url()).pathname.startsWith("/manage/content/article")
  ) {
    await page.goto(articles, { waitUntil: "domcontentloaded" });
  }
  await button(page, fb ? createFB : createOA)
    .waitFor({ state: "visible", timeout: 12000 })
    .catch(() => {
      throw new BrowserIssue(error);
    });
  ensure(managerURL(page, platform), error);
  const url = new URL(page.url());
  const asset = url.searchParams.get("asset_id");
  if (fb)
    ensure(
      /^\d+$/.test(asset || ""),
      "Chọn Trang trong Meta Business Suite để hiện mã Trang trên địa chỉ, rồi thử lại.",
    );
  const candidates = await names(page, fb);
  const name =
    expected?.name || candidates.find(([, rank]) => rank > 0)?.[0] || "";
  const target = fb ? asset : (await oaId(page)) || name;
  if (expected) {
    ensure(
      candidates.some(([n]) => n === name) && expected.target === target,
      "Tên kênh hoặc mã Trang đã thay đổi. Chọn lại đúng kênh rồi kiểm tra.",
    );
  }
  return { target, name };
}
async function destination(page, platform, identity) {
  ensure(
    managerURL(page, platform),
    "Đã rời trang quản lý. Hãy kiểm tra phiên đăng nhập.",
  );
  if (platform === "Zalo OA") {
    ensure(
      (await names(page, false)).some(([n]) => n === identity.name) &&
        (identity.target === identity.name ||
          (await oaId(page)) === identity.target),
      "Không xác nhận được tên OA trong trình soạn bài.",
    );
    return;
  }
  ensure(
    new URL(page.url()).searchParams.get("asset_id") === identity.target,
    "Mã Trang Facebook trong trình soạn bài không khớp.",
  );
  const selectors = page
    .locator(
      '[role="combobox"],[aria-haspopup="listbox"],[aria-haspopup="menu"],button,[role="button"]',
    )
    .filter({ visible: true });
  const found = await selectors.evaluateAll((els, name) => {
    return els.some((el) => {
      const text = [
        el.innerText,
        el.getAttribute("aria-label"),
        ...Array.from(
          el.querySelectorAll("[alt],[aria-label]"),
          (n) => n.alt || n.getAttribute("aria-label"),
        ),
      ]
        .filter(Boolean)
        .join("\n");
      const lines = text.split(/\n/).map((s) => s.trim());
      const label =
        /^(post to|đăng lên|đăng trên|đăng ở|đăng bài lên|đăng tại)\s*:?$/i;
      const nearby = [
        el.previousElementSibling,
        el.parentElement?.previousElementSibling,
        el.parentElement?.parentElement?.previousElementSibling,
      ].some((s) => s && label.test(s.innerText?.trim()));
      return (
        lines.includes(name) &&
        (nearby || lines.some((s) => label.test(s))) &&
        el.querySelectorAll("img").length <= 1 &&
        !el.querySelector(
          '[title*="instagram" i], [data-icon*="instagram" i]',
        ) &&
        !/(instagram|tài khoản khác|\+\s*\d|và \d|and \d|destinations|vị trí khác|@)/i.test(
          text,
        )
      );
    });
  }, identity.name);
  ensure(
    found,
    "Chưa xác nhận được duy nhất Trang Facebook trong mục Đăng lên. Bỏ chọn Instagram hoặc kênh khác rồi kiểm tra.",
  );
}

async function fillEditor(page, fb, text) {
  const selector = fb
    ? '[contenteditable="true"][role="textbox"],[data-lexical-editor="true"],.notranslate[contenteditable="true"],textarea[placeholder*="bài viết"]'
    : '.ql-editor[contenteditable="true"],.ck-editor__editable[contenteditable="true"],[contenteditable="true"],textarea[name="content"]';
  let editor = page.locator(selector).filter({ visible: true });
  if (!fb && !(await editor.count())) {
    const frame = page.locator(
      'iframe.cke_wysiwyg_frame,iframe.tox-edit-area__iframe,iframe[title*="edit" i]',
    );
    if ((await frame.count()) === 1)
      editor = frame.contentFrame().locator('body[contenteditable="true"]');
  }
  await editor.waitFor({ state: "visible" });
  const read = () =>
    editor.evaluate((el) =>
      (el.value ?? el.innerText).trim().replace(/\s+/g, " "),
    );
  ensure(
    !(await read()),
    "Trình soạn bài đã có nội dung. Kiểm tra bản nháp trên nền tảng.",
  );
  await editor.fill(text);
  await editor.blur();
  ensure(
    (await read()) === text.replace(/\s+/g, " "),
    "Nội dung trên trang chưa khớp với bản nháp.",
  );
  return async () =>
    ensure(
      (await read()) === text.replace(/\s+/g, " "),
      "Nội dung bài đã thay đổi.",
    );
}

async function attach(page, fb, bytes) {
  const file = {
    name: "postly.jpg",
    mimeType: "image/jpeg",
    buffer: fb
      ? Buffer.from(bytes)
      : await sharp(bytes)
          .resize(1600, 900, { fit: "contain", background: "#ffffff" })
          .jpeg({ quality: 84 })
          .toBuffer(),
  };
  const previews = page
    .locator(
      'img[src^="blob:"],img[src^="data:image/jpeg"],[class*="cover" i] img,[class*="preview" i] img,[class*="upload" i] img,[role="main"] img[src*="scontent"]',
    )
    .filter({ visible: true });
  const before = new Set(
    await previews.evaluateAll((els) => els.map((el) => el.src)),
  );
  const inputs = page.locator(
    'input[type="file"][accept*="image"], input[type="file"][accept*="jpg"], input[type="file"][accept*="png"]',
  );
  if ((await inputs.count()) === 1) await inputs.setInputFiles(file);
  else {
    const picker = button(
      page,
      fb
        ? /^(add photo|add photos|thêm ảnh|thêm ảnh\/video|add photo\/video)$/i
        : /^(chọn ảnh|tải ảnh lên|tải lên|ảnh đại diện|thêm ảnh|chọn ảnh đại diện)$/i,
    );
    const [chooser] = await Promise.all([
      page.waitForEvent("filechooser"),
      picker.click(),
    ]);
    await chooser.setFiles(file);
  }
  const until = Date.now() + 25000;
  while (Date.now() < until) {
    const dialog = page
      .locator('[role="dialog"],.modal,.ant-modal')
      .filter({ visible: true })
      .filter({ hasText: /crop|cắt ảnh|chỉnh sửa ảnh/i });
    const apply = button(dialog, /^(áp dụng|xong|lưu|done|apply|xác nhận)$/i);
    if (await apply.isVisible()) await apply.click();
    const src = await previews.evaluateAll((els) =>
      els
        .filter((el) => el.complete && el.naturalWidth > 60)
        .map((el) => el.src),
    );
    if (src.some((s) => !before.has(s)) && !(await dialog.count())) return;
    await page.waitForTimeout(350);
  }
  throw new BrowserIssue(
    "Chưa xác nhận được ảnh tải lên. Kiểm tra trình soạn bài.",
  );
}

export async function compose(page, platform, identity, post, bytes) {
  const fb = platform === "Facebook";
  const context = page.context();
  const previous = new Set(context.pages());
  const trigger = button(page, fb ? createFB : createOA);
  await trigger.click();
  const titleSelector =
    'input[placeholder*="tiêu đề" i],textarea[placeholder*="tiêu đề" i],input[name="title"],input[maxlength="150"]';
  const isEditor = fb ? '[contenteditable="true"],textarea' : titleSelector;
  const until = Date.now() + 16000;
  let form;
  while (Date.now() < until) {
    form =
      context
        .pages()
        .find((p) => !previous.has(p) && managerURL(p, platform)) || page;
    if (await form.locator(isEditor).filter({ visible: true }).count()) break;
    await page.waitForTimeout(250);
  }
  await destination(form, platform, identity);
  const title = post.text.split("\n")[0].trim();
  const headline = form.locator(titleSelector).filter({ visible: true });
  if (!fb) {
    ensure(
      !(await headline.inputValue()),
      "Bài viết đã có tiêu đề. Kiểm tra bản nháp trên Zalo OA.",
    );
    await headline.fill(title);
  }
  const checkBody = await fillEditor(form, fb, post.text);
  if (bytes) await attach(form, fb, bytes);
  const publish = form
    .getByRole("button", {
      name: fb
        ? /^(publish|đăng|đăng ngay|post now|publish now)$/i
        : /^(xuất bản|đăng bài|xuất bản ngay)$/i,
    })
    .filter({ visible: true });
  const success = fb
    ? /^(your post (has been |was )?published|post published|đã đăng bài viết|bài viết (của bạn )?đã được đăng|đăng bài viết thành công)/i
    : /^(xuất bản (bài viết )?thành công|bài viết đã được xuất bản|đăng bài viết thành công)/i;
  const receipt = form.getByText(success).filter({ visible: true }).first();
  await publish.waitFor({ state: "visible" });
  ensure(
    !(await receipt.isVisible()),
    "Đang hiển thị thông báo cũ, hãy kiểm tra kênh.",
  );
  await checkBody();
  if (!fb)
    ensure(
      (await headline.inputValue()) === title,
      "Tiêu đề Zalo OA đã thay đổi.",
    );
  await destination(form, platform, identity);
  try {
    await publish.click({ timeout: 20000 });
    if (!fb) {
      const modal = form
        .locator('[role="dialog"],.modal,.ant-modal')
        .filter({ visible: true })
        .filter({ hasText: /xuất bản bài viết/i });
      const confirm = modal.getByRole("button", {
        name: /^(xuất bản|xác nhận|xuất bản ngay)$/i,
      });
      await Promise.race([
        receipt.waitFor({ timeout: 5000 }),
        confirm.waitFor({ timeout: 5000 }),
      ]).catch(() => {});
      if ((await confirm.isVisible()) && !(await receipt.isVisible())) {
        await destination(form, platform, identity);
        await confirm.click();
      }
    }
    await receipt.waitFor({ state: "visible", timeout: 25000 });
    return { status: "published", message: "Nền tảng đã xác nhận đăng bài." };
  } catch {
    throw new BrowserIssue(
      "Chưa thấy xác nhận sau khi bấm đăng. Kiểm tra bài trên kênh trước khi gửi lại.",
    );
  }
}
