import { ensure } from "./browser-ui.js";

// The professional composer moves away from /me/ and has no profile link.
// Compare the header and avatar with the preview, never with typed content.
export async function profileEvidence(page) {
  return page.evaluate(() => {
    const outsideFeed = (el) =>
      el.getClientRects().length &&
      !el.closest(
        'article,aside,nav,[role="feed"],[role="article"],[role="dialog"],[role="complementary"]',
      );
    const names = [
      ...document.querySelectorAll("main :is(h1,h2),[role=main] :is(h1,h2)"),
    ]
      .filter(outsideFeed)
      .map((n) => n.innerText.trim());
    const avatars = [
      ...document.querySelectorAll("main svg image,[role=main] svg image"),
    ]
      .filter(outsideFeed)
      .filter((n) => {
        const { width, height } = n.getBoundingClientRect();
        return width >= 96 && width === height;
      })
      .map((n) => n.getAttribute("xlink:href") || n.getAttribute("href"))
      .filter(Boolean);
    return { names, avatar: avatars.length === 1 ? avatars[0] : null };
  });
}

export async function verifyPreview(dialog, evidence) {
  const header = dialog
    .getByText(/^(Bản xem trước|Preview)$/i)
    .filter({ visible: true });
  await header.waitFor({ timeout: 6000 });
  const matches = await header.evaluate((heading, { names, avatar }) => {
    if (!avatar) return false;
    // CDN thumbnails use different size directories and query parameters.
    const filename = (src) =>
      new URL(src, location.href).pathname.split("/").pop();
    for (let node = heading.parentElement; node; node = node.parentElement) {
      if (node.querySelector("[role=textbox],[contenteditable=true]"))
        return false;
      const img = node.querySelector("img");
      if (!img) continue;
      const author = node.innerText.split("\n")[1]?.trim();
      const id = filename(avatar);
      return (
        !!author &&
        names.includes(author) &&
        id.length > 12 &&
        filename(img.currentSrc || img.src) === id
      );
    }
    return false;
  }, evidence);
  ensure(
    matches,
    "Tên hoặc ảnh tác giả trong bản xem trước không khớp hồ sơ Facebook. Đã dừng.",
  );
}

const privateLabel = /^(Chỉ mình tôi|Only me)$/i;

// Only consult matching responses when Facebook displays a query error.
// Keep no request bodies, cookies, error text or account information.
export function observeQueryError(page) {
  const responses = [];
  const collect = (request) => {
    if (
      request.url() === "https://www.facebook.com/api/graphql/" &&
      request.method() === "POST"
    ) {
      responses.push(request);
      if (responses.length > 12) responses.shift();
    }
  };
  page.on("requestfinished", collect);
  return {
    stop: () => page.off("requestfinished", collect),
    async code() {
      for (const request of responses.reverse()) {
        try {
          const response = await request.response();
          for (const line of (await response.text()).split("\n")) {
            if (!line.includes("1675030")) continue;
            const { errors } = JSON.parse(line.replace(/^for \(;;\);/, ""));
            if (
              errors?.some(
                (e) =>
                  Number(e.code) === 1675030 &&
                  e.severity === "CRITICAL" &&
                  e.message?.includes("field_exception"),
              )
            )
              return "1675030 · field_exception";
          }
        } catch {
          /* The UI message remains sufficient to stop delivery. */
        }
      }
      return "";
    },
  };
}
const privateButton =
  /^(Đối tượng của bài viết\s+Chỉ mình tôi|Post audience\s+Only me)$/i;
const audienceButton = (dialog) =>
  dialog.getByRole("button", {
    name: /^(Đối tượng của bài viết|Post audience)\s/i,
  });
const privacyError =
  "Chưa xác nhận được Chỉ mình tôi. Postly đã dừng trước khi đăng.";

export async function choosePrivate(dialog) {
  const button = audienceButton(dialog);
  await button.waitFor({ timeout: 5000 });
  if (privateButton.test((await button.innerText()).trim())) return;
  await button.click();
  const label = dialog.locator("label").filter({ hasText: privateLabel });
  await label.click({ timeout: 5000 });
  await label
    .locator("input[type=radio]:checked")
    .waitFor({ state: "attached", timeout: 3000 });
  // Facebook may initially check the default box for the current audience.
  const defaults = dialog.locator("input[type=checkbox]");
  ensure(
    (await defaults.count()) === 1 &&
      !(await defaults.isChecked()) &&
      !(await dialog.locator("[role=checkbox][aria-checked=true]").count()),
    "Không thể giữ nguyên đối tượng mặc định của Facebook. Đã dừng.",
  );
  await dialog
    .getByRole("button", { name: /^(Xong|Done)$/i })
    .click({ timeout: 5000 });
  await button.waitFor({ timeout: 5000 });
}

export async function verifyPrivate(dialog) {
  const button = audienceButton(dialog);
  const lock = dialog
    .locator(
      '[aria-label="Đã chia sẻ với Chỉ mình tôi"],[aria-label="Shared with Only me"]',
    )
    .filter({ visible: true });
  const story = dialog.getByRole("button", {
    name: /^(Chia sẻ lên tin Tắt|Share to story Off)$/i,
  });
  const groups = dialog.getByText(
    /^(Đặt bài viết ở chế độ công khai để chia sẻ|Make (your |this )?post public to share)$/i,
  );
  // Facebook redraws the preview after closing the picker.
  await Promise.all(
    [lock, story, groups].map((control) =>
      control.waitFor({ state: "visible", timeout: 4000 }),
    ),
  ).catch(() => ensure(false, privacyError));
  ensure(
    (await button.isVisible()) &&
      privateButton.test((await button.innerText()).trim()) &&
      (await lock.count()) === 1 &&
      (await story.isVisible()) &&
      (await groups.isVisible()) &&
      !(await dialog
        .locator(
          "[role=switch][aria-checked=true],[role=checkbox][aria-checked=true],input[type=checkbox]:checked",
        )
        .count()),
    privacyError,
  );
}
