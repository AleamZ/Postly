import { chromium, devices } from "playwright-core";
import { mobileProfile, publishMobilePrivate } from "./facebook-mobile.js";
import { installation, defaultBrowser, oldDefault } from "./browser-options.js";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  channels,
  db,
  dir,
  encrypt,
  getSetting,
  setSetting,
  secret,
  readMedia,
  removeChannel,
} from "./db.js";
import { stamp, personal, supportsPersonalPost } from "./shared.js";
import {
  personalHome,
  identifyPersonal,
  personalPage,
  personalComposer,
} from "./personal-ui.js";
import {
  identify,
  manager,
  selectedPage,
  compose,
  BrowserIssue,
  ensure,
} from "./browser-ui.js";

const locks = new Set();
let pending;
const platforms = z.enum(["Facebook", "Zalo OA", ...personal]);
const editorWindows = new Map();
const home = (platform, target) =>
  personal.includes(platform)
    ? personalHome(platform, target)
    : manager(platform, target);
export const loginLinks = Object.fromEntries(
  platforms.options.map((platform) => [platform, home(platform)]),
);
async function inspect(page, platform, expected) {
  try {
    return await (personal.includes(platform)
      ? identifyPersonal(page, platform, expected)
      : identify(page, platform, expected));
  } catch (e) {
    if (e instanceof BrowserIssue) throw e;
    if (page.isClosed())
      throw new BrowserIssue("Cửa sổ đăng nhập đã đóng. Hãy mở lại phiên.");
    throw new BrowserIssue(
      "Chưa đọc được thông tin " +
        platform +
        ". Đợi trang tải xong rồi bấm Nhận diện lại.",
    );
  }
}
const profiles = path.resolve(dir, "browser-profiles");
function profile(id) {
  return path.join(profiles, z.string().uuid().parse(id));
}
export function isBrowser(id) {
  return (
    typeof id === "string" &&
    channels(false).some((c) => c.id === id) &&
    secret(id).provider === "browser"
  );
}
function load(id) {
  ensure(isBrowser(id), "Kênh trình duyệt không còn kết nối.");
  const c = channels(false).find((c) => c.id === id);
  return { ...c, browser: oldDefault, profileId: id, ...secret(id) };
}
async function locked(id, task) {
  ensure(
    !locks.has(id) && !editorWindows.has(id),
    "Hồ sơ đang được sử dụng. Đóng cửa sổ soạn bài rồi thử lại.",
  );
  locks.add(id);
  try {
    return await task();
  } catch (e) {
    if (e instanceof BrowserIssue) throw e;
    throw new BrowserIssue(
      "Không thao tác được trên trang quản lý. Kiểm tra đăng nhập, quyền đăng và giao diện soạn bài.",
    );
  } finally {
    locks.delete(id);
  }
}
async function launch(id, interactive, browser, mobile = false) {
  const installed = installation(browser);
  ensure(
    installed,
    "Trình duyệt chưa được cài hoặc đã bị gỡ. Chọn trình duyệt khác rồi đăng nhập lại.",
  );
  await mkdir(profiles, { recursive: true, mode: 0o700 });
  const options = {
    headless: !interactive,
    chromiumSandbox: true,
    locale: "vi-VN",
    viewport: { width: 1360, height: 940 },
    ...(mobile ? { ...devices["Pixel 7"], serviceWorkers: "block" } : {}),
    acceptDownloads: false,
    executablePath: installed.executablePath,
    timeout: browser === "opera-gx" ? 75000 : 30000,
  };
  try {
    const context = await chromium.launchPersistentContext(
      profile(id),
      options,
    );
    context.setDefaultTimeout(12000);
    context.setDefaultNavigationTimeout(30000);
    return context;
  } catch {
    throw new BrowserIssue(
      "Không mở được hồ sơ " +
        installed.label +
        ". Đóng cửa sổ bị treo hoặc chọn trình duyệt khác.",
    );
  }
}
async function discard(id) {
  await rm(profile(id), {
    recursive: true,
    force: true,
    maxRetries: 5,
    retryDelay: 300,
  }).catch(() => {
    throw new BrowserIssue(
      "Không xóa được hồ sơ. Đóng Chromium và kiểm tra thư mục .data/browser-profiles.",
    );
  });
}
async function dispose(flow) {
  clearTimeout(flow.timer);
  if (!flow.reconnect) forgetPending();
  await flow.context?.close().catch(() => {});
  if (!flow.reconnect || flow.switching) await discard(flow.profileId);
}
export function browserPending() {
  if (!pending) return null;
  const { platform, flowId, reconnect, closed, browser, switching } = pending;
  return {
    platform,
    flowId,
    reconnect,
    browser,
    switching,
    closed: !!closed,
    detected:
      personal.includes(platform) && !closed
        ? pending.identity?.name
        : undefined,
  };
}
function record(id, identity, ok, note) {
  const result = {
    at: stamp(),
    identity: identity.target,
    name: identity.name,
    ok,
    note,
  };
  db.prepare("INSERT OR REPLACE INTO checks VALUES(?,?)").run(
    id,
    JSON.stringify(result),
  );
  return result;
}
function scheduleExpiry(flow) {
  clearTimeout(flow.timer);
  flow.expires = Date.now() + 15 * 60 * 1000;
  if (!flow.reconnect) {
    const { id, platform, browser, flowId, expires } = flow;
    setSetting(
      "pendingBrowser",
      JSON.stringify({ id, platform, browser, flowId, expires }),
    );
  }
  flow.timer = setTimeout(
    () => {
      if (pending !== flow) return;
      if (locks.has(flow.id)) return scheduleExpiry(flow);
      pending = null;
      dispose(flow).catch(() =>
        console.warn("Postly: kiểm tra thư mục hồ sơ trình duyệt."),
      );
    },
    15 * 60 * 1000,
  );
  flow.timer.unref();
}
function forgetPending() {
  db.prepare("DELETE FROM settings WHERE id='pendingBrowser'").run();
}
// Persist the association with an unconfirmed profile, never credentials or tab contents.
export function restorePending() {
  const value = getSetting("pendingBrowser");
  if (!value || pending) return;
  let flow;
  try {
    flow = z
      .object({
        id: z.string().uuid(),
        flowId: z.string().uuid(),
        platform: platforms,
        browser: z.string(),
        expires: z.number(),
      })
      .parse(JSON.parse(value));
  } catch {
    forgetPending();
    return;
  }
  if (
    !installation(flow.browser) ||
    !existsSync(profile(flow.id)) ||
    channels(false).some(
      (c) =>
        c.id === flow.id ||
        (isBrowser(c.id) && load(c.id).profileId === flow.id),
    )
  ) {
    forgetPending();
    return;
  }
  if (flow.expires <= Date.now()) {
    forgetPending();
    return;
  }
  pending = {
    ...flow,
    profileId: flow.id,
    reconnect: false,
    switching: false,
    closed: true,
  };
  scheduleExpiry(pending);
}
async function openLogin(flow, resume = false) {
  const context = await launch(flow.profileId, true, flow.browser);
  flow.context = context;
  flow.closed = false;
  flow.identity = null;
  context.once("close", () => {
    if (flow.context === context) flow.closed = true;
  });
  try {
    const prior =
      resume &&
      context
        .pages()
        .find(
          (p) =>
            new URL(p.url()).origin ===
            new URL(loginLinks[flow.platform]).origin,
        );
    const page =
      prior ||
      context.pages().find((p) => p.url() === "about:blank") ||
      (await context.newPage());
    const url =
      resume && flow.platform === "Facebook cá nhân"
        ? personalHome(flow.platform, true)
        : loginLinks[flow.platform];
    flow.loginTab = page;
    await page.goto(url, { waitUntil: "commit" });
    await page.bringToFront();
    scheduleExpiry(flow);
    return browserPending();
  } catch {
    await context.close().catch(() => {});
    throw new BrowserIssue(
      "Không mở được trang đăng nhập " +
        flow.platform +
        ". Kiểm tra kết nối mạng rồi thử lại.",
    );
  }
}
async function start(body) {
  ensure(!pending, "Đã có cửa sổ đăng nhập. Hoàn tất hoặc hủy phiên hiện tại.");
  const platform = platforms.parse(body.platform);
  const reconnect = body.id !== undefined;
  const id = reconnect ? z.string().uuid().parse(body.id) : randomUUID();
  const prior = reconnect ? load(id) : null;
  if (prior) ensure(prior.platform === platform, "Sai nền tảng.");
  const browser =
    body.browser === undefined
      ? (prior?.browser ?? defaultBrowser)
      : body.browser;
  ensure(installation(browser), "Chọn trình duyệt có trong danh sách.");
  const switching = !!prior && browser !== prior.browser;
  const profileId = switching ? randomUUID() : (prior?.profileId ?? id);
  return locked(id, async () => {
    const flow = (pending = {
      id,
      platform,
      reconnect,
      browser,
      profileId,
      switching,
      flowId: randomUUID(),
    });
    try {
      return await openLogin(flow);
    } catch (e) {
      pending = null;
      await dispose(flow);
      throw e;
    }
  });
}
export async function browserAction(body) {
  if (body.step === "start") return start(body);
  const flow = pending;
  ensure(
    flow && body.flowId === flow.flowId,
    "Phiên đã hết hạn. Vui lòng mở lại.",
  );
  const { platform, id, reconnect } = flow;
  return locked(id, async () => {
    if (body.step === "cancel") {
      await dispose(flow);
      pending = null;
      return { ok: true };
    }
    if (body.step === "resume") {
      ensure(flow.closed, "Phiên đang mở.");
      return openLogin(flow, true);
    }
    ensure(!flow.closed, "Cửa sổ đã đóng. Hãy mở lại phiên.");
    const individual = personal.includes(platform);
    const page = individual
      ? await personalPage(flow.context, platform, flow.loginTab)
      : selectedPage(flow.context, platform);
    if (body.step === "inspect") {
      flow.identity = null;
      const identity = await inspect(
        page,
        platform,
        reconnect ? load(id) : null,
      );
      flow.identity = identity;
      scheduleExpiry(flow);
      return {
        name: identity.name,
        asset:
          platform === "Facebook" || identity.target !== identity.name
            ? identity.target
            : null,
      };
    }
    ensure(body.step === "finish" && flow.identity, "Hãy kiểm tra kênh trước.");
    const name = z.string().trim().min(1).max(100).parse(body.name);
    const target =
      individual ||
      platform === "Facebook" ||
      flow.identity.target !== flow.identity.name
        ? flow.identity.target
        : name;
    if (reconnect)
      ensure(
        load(id).name === name,
        "Không thể thay đổi kênh khi đăng nhập lại.",
      );
    if (individual)
      ensure(name === flow.identity.name, "Hãy kiểm tra lại tên tài khoản.");
    const identity = await inspect(page, platform, { name, target });
    ensure(
      !channels(false).some(
        (c) =>
          c.id !== id &&
          c.platform === platform &&
          secret(c.id).provider === "browser" &&
          secret(c.id).target === target,
      ),
      "Kênh này đã có hồ sơ. Hủy và chọn Đăng nhập lại trên kênh đã lưu.",
    );
    await flow.context.close();
    const oldProfile = reconnect ? load(id).profileId : null;
    const next = encrypt({
      provider: "browser",
      target,
      browser: flow.browser,
      profileId: flow.profileId,
    });
    if (!reconnect) {
      db.prepare("INSERT INTO channels VALUES(?,?,?,?)").run(
        id,
        name,
        platform,
        next,
      );
    } else db.prepare("UPDATE channels SET secret=? WHERE id=?").run(next, id);
    clearTimeout(flow.timer);
    if (!reconnect) forgetPending();
    pending = null;
    record(
      id,
      identity,
      true,
      individual
        ? "Đã nhận diện tài khoản cá nhân trong hồ sơ riêng."
        : "Đã nhận diện kênh trong hồ sơ trình duyệt riêng.",
    );
    if (flow.switching) {
      try {
        await discard(oldProfile);
      } catch {
        return {
          id,
          warning: "Đã đổi trình duyệt. Không xóa được hồ sơ cũ trên máy.",
        };
      }
    }
    return { id };
  });
}

async function withChannel(id, task, mobile = false) {
  return locked(id, async () => {
    ensure(
      pending?.id !== id,
      "Kênh đang đăng nhập lại. Hoàn tất trước khi sử dụng.",
    );
    const channel = load(id);
    ensure(
      existsSync(profile(channel.profileId)),
      "Thiếu hồ sơ trình duyệt. Vui lòng đăng nhập lại.",
    );
    const context = await launch(
      channel.profileId,
      false,
      channel.browser,
      mobile,
    );
    try {
      if (mobile) {
        const page = await context.newPage();
        await mobileProfile(page, channel);
        return await task(page, channel);
      }
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(home(channel.platform, channel.target), {
        waitUntil: "domcontentloaded",
      });
      await inspect(page, channel.platform, channel);
      return await task(page, channel);
    } finally {
      await context.close().catch(() => {});
    }
  });
}
export async function checkBrowser(id) {
  const identity = load(id);
  try {
    return await withChannel(id, () =>
      record(id, identity, true, "Phiên đang hoạt động và tên kênh khớp."),
    );
  } catch (e) {
    if (!isBrowser(id)) throw e;
    return record(id, identity, false, e.message);
  }
}
export async function publishBrowser(post, id) {
  const c = load(id);
  const mobile =
    c.platform === "Facebook cá nhân" &&
    post.facebookOnlyMe === true &&
    !post.image;
  if (
    personal.includes(c.platform) &&
    (!post.autoPersonal || !supportsPersonalPost(c.platform))
  ) {
    return {
      status: "manual",
      message:
        c.platform === "Zalo cá nhân"
          ? "Đăng lên Nhật ký trong ứng dụng Zalo."
          : c.platform === "TikTok cá nhân"
            ? "Hoàn tất trong TikTok Studio hoặc ứng dụng TikTok."
            : "Mở bản nháp và duyệt trước khi đăng.",
    };
  }
  let verified = false;
  try {
    return await withChannel(
      id,
      async (page, channel) => {
        verified = true;
        record(id, channel, true, "Đã kiểm tra phiên trước khi soạn bài.");
        if (mobile) return publishMobilePrivate(page, channel, post);
        const bytes = post.image?.startsWith("/media/")
          ? readMedia(post.image)
          : null;
        ensure(
          (!post.image &&
            ["Facebook", "Facebook cá nhân"].includes(channel.platform)) ||
            bytes,
          "Không tìm thấy ảnh trong thư viện.",
        );
        if (personal.includes(channel.platform))
          return personalComposer(page, channel, post, bytes, true);
        return compose(page, channel.platform, channel, post, bytes);
      },
      mobile,
    );
  } catch (e) {
    if (!verified && isBrowser(id)) record(id, load(id), false, e.message);
    return {
      status: personal.includes(c.platform) ? "manual" : "failed",
      message:
        e instanceof BrowserIssue
          ? e.message
          : "Cần kiểm tra lại hồ sơ trình duyệt.",
    };
  }
}
export async function openPersonalEditor(post, id) {
  const existing = editorWindows.get(id);
  if (existing) {
    ensure(
      existing.postId === post.id,
      "Hãy đóng cửa sổ bài trước trên kênh này.",
    );
    await existing.page.bringToFront();
    return { message: "Đã mở lại cửa sổ bài viết." };
  }
  return locked(id, async () => {
    const channel = load(id);
    ensure(
      personal.includes(channel.platform) &&
        pending?.id !== id &&
        existsSync(profile(channel.profileId)),
      "Kiểm tra lại kết nối cá nhân.",
    );
    const context = await launch(channel.profileId, true, channel.browser);
    try {
      const page = context.pages()[0] || (await context.newPage());
      await page.goto(home(channel.platform, channel.target), {
        waitUntil: "domcontentloaded",
      });
      await identifyPersonal(page, channel.platform, channel);
      context.once("close", () => editorWindows.delete(id));
      page.once("close", () => context.close().catch(() => {}));
      editorWindows.set(id, { postId: post.id, page });
      const bytes = post.image ? readMedia(post.image) : null;
      try {
        ensure(!post.image || bytes, "Ảnh không còn trong thư viện.");
        return {
          message: await personalComposer(page, channel, post, bytes, false),
        };
      } catch {
        return {
          message:
            "Chưa điền đủ bản nháp. Kiểm tra cửa sổ và dùng nút sao chép hoặc tải ảnh.",
        };
      }
    } catch (e) {
      await context.close().catch(() => {});
      throw e;
    }
  });
}
export async function closePersonalEditor(postId, id) {
  const entry = editorWindows.get(id);
  ensure(
    entry?.postId === postId && typeof postId === "string" && !locks.has(id),
    "Cửa sổ đã đóng hoặc đang bận.",
  );
  await entry.page.context().close();
}
export function openEditors() {
  return Object.fromEntries(
    [...editorWindows].map(([id, entry]) => [id, entry.postId]),
  );
}
export async function removeBrowser(id) {
  ensure(
    pending?.id !== id && !locks.has(id) && !editorWindows.has(id),
    "Hoàn tất thao tác trong hồ sơ trước khi gỡ.",
  );
  const { profileId } = load(id);
  removeChannel(id);
  db.prepare("DELETE FROM checks WHERE channel=?").run(id);
  await discard(profileId);
}
