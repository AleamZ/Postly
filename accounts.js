import { z } from "zod";
import {
  db,
  channels,
  posts,
  secret,
  requireThat,
  rotateToken,
  encrypt,
  decrypt,
  addChannel,
} from "./db.js";
import { direct, stamp } from "./shared.js";
import { credentials, profile } from "./providers.js";

db.exec(
  "CREATE TABLE IF NOT EXISTS checks(channel TEXT PRIMARY KEY, result TEXT)",
);
const getCheck = (id) =>
  JSON.parse(
    db.prepare("SELECT result FROM checks WHERE channel=?").get(id)?.result ||
      "null",
  );
export function botKey() {
  const row = db.prepare("SELECT value FROM settings WHERE id='bot_key'").get();
  return (
    process.env.TELEGRAM_BOT_TOKEN || (row ? decrypt(row.value).token : "")
  );
}
export async function attachBot(input, request = fetch) {
  const target = z
    .string()
    .trim()
    .regex(/^(@\w+|-?\d+)$/)
    .parse(input.target);
  const token = botKey() || z.string().trim().min(1).max(4096).parse(input.bot);
  const info = await inspect("Telegram", { target, token }, request);
  requireThat(
    !channels(false).some(
      (c) =>
        c.platform === "Telegram" &&
        (secret(c.id).target === info.identity ||
          getCheck(c.id)?.identity === info.identity),
    ),
    "Kênh Telegram đã được thêm.",
  );
  const id = addChannel({
    platform: "Telegram",
    name: info.name.slice(0, 50),
    target: info.identity,
    token,
  });
  if (!botKey())
    db.prepare("INSERT OR REPLACE INTO settings VALUES('bot_key',?)").run(
      encrypt({ token }),
    );
  db.prepare("INSERT OR REPLACE INTO checks VALUES(?,?)").run(
    id,
    JSON.stringify({ ...info, at: stamp(), ok: true }),
  );
  return id;
}
export function accountChecks() {
  return Object.fromEntries(
    channels(false).map(({ id }) => [id, getCheck(id)]),
  );
}
async function inspect(platform, { target, token }, request) {
  async function read(url, headers = {}) {
    let res, body;
    try {
      res = await request(url, {
        method: "GET",
        redirect: "error",
        headers,
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) body = await res.json();
    } catch {
      throw Error("Không đọc được phản hồi. Kiểm tra mạng và thử lại.");
    }
    requireThat(
      res.ok && body,
      "Không xác minh được tài khoản (HTTP " +
        res.status +
        "). Kiểm tra token, ID và quyền truy cập.",
    );
    return body;
  }
  const limited =
    "Đã xác minh tài khoản. Quyền đăng sẽ được kiểm tra khi gửi bài.";
  if (platform === "Zalo OA") {
    const { error, data } = await read(
      "https://openapi.zalo.me/v2.0/oa/getoa",
      { access_token: token },
    );
    requireThat(
      error === 0 && data?.oaid && data.name,
      "Kiểm tra token và quyền quản lý thông tin OA.",
    );
    return { identity: String(data.oaid), name: data.name, note: limited };
  }
  if (platform === "Telegram") {
    requireThat(/^\d+:[\w-]+$/.test(token), "Bot token không đúng định dạng.");
    const base = "https://api.telegram.org/bot" + token + "/";
    const bot = (await read(base + "getMe")).result;
    requireThat(bot?.id, "Không đọc được thông tin bot.");
    const chat = (
      await read(base + "getChat?chat_id=" + encodeURIComponent(target))
    ).result;
    requireThat(chat?.id, "Kiểm tra Chat ID và quyền của bot.");
    let note = limited;
    if (chat.type !== "private") {
      const member = (
        await read(
          base + "getChatMember?chat_id=" + chat.id + "&user_id=" + bot.id,
        )
      ).result;
      requireThat(
        member && !["left", "kicked"].includes(member.status),
        "Bot không còn trong nhóm.",
      );
      if (chat.type === "channel") {
        requireThat(
          member.can_post_messages === true,
          "Cấp quyền đăng tin cho bot quản trị kênh.",
        );
        note = "Bot có quyền đăng tin trên kênh.";
      }
    }
    return {
      identity: String(chat.id),
      name: chat.title || chat.username || chat.first_name || target,
      note,
    };
  }
  const graph = (route) =>
    read(
      "https://graph.facebook.com/" +
        (process.env.META_VERSION || "v27.0") +
        "/" +
        route,
      { Authorization: "Bearer " + token },
    );
  if (platform === "Facebook") {
    const page = await graph("me?fields=id,name,category");
    requireThat(
      page.category && String(page.id) === target,
      "Page ID không khớp với Page access token.",
    );
    return { identity: target, name: page.name, note: limited };
  }
  const account = await graph(target + "?fields=id,username");
  requireThat(
    String(account.id) === target && account.username,
    "Không đọc được tài khoản Instagram.",
  );
  const permissions = await graph("me/permissions");
  requireThat(
    permissions.data?.some(
      (p) =>
        p.permission === "instagram_content_publish" && p.status === "granted",
    ),
    "Thiếu quyền instagram_content_publish qua Facebook Login.",
  );
  return {
    identity: target,
    name: "@" + account.username,
    note: "Token có quyền instagram_content_publish. Nền tảng kiểm tra bài khi đăng.",
  };
}
export async function checkAccount(input, request = fetch) {
  const { id, token } = z
    .object({
      id: z.string().uuid(),
      token: z.string().trim().min(1).max(4096).optional(),
    })
    .parse(input);
  const channel = channels(false).find((c) => c.id === id);
  requireThat(
    channel && (direct.includes(channel.platform) || secret(id).provider),
    "Chỉ kiểm tra được kênh kết nối trực tiếp.",
  );
  const old = token ? secret(id) : await credentials(id, request),
    prior = getCheck(id);
  requireThat(!token || !old.provider, "Hãy đăng nhập lại để gia hạn quyền.");
  let result;
  try {
    let info;
    if (old.provider && old.provider !== "meta") {
      const account = await profile(old.provider, old.token, request);
      requireThat(
        account.target === old.target,
        "Kênh không khớp với tài khoản đã đăng nhập.",
      );
      info = {
        identity: old.target,
        name: account.name,
        note: "Đã xác minh tài khoản. Nền tảng kiểm tra quyền đăng khi gửi bài.",
      };
    } else
      info = await inspect(
        channel.platform,
        { ...old, token: token || old.token },
        request,
      );
    requireThat(
      !prior?.identity || prior.identity === info.identity,
      "Tài khoản đã thay đổi. Hãy thêm kênh mới.",
    );
    result = { ...info, ok: true, at: stamp() };
  } catch (e) {
    if (token) throw e;
    result = {
      ok: false,
      at: stamp(),
      identity: prior?.identity,
      note: e.message,
    };
  }
  requireThat(
    channels(false).some((c) => c.id === id) && secret(id).token === old.token,
    "Cấu hình đã thay đổi, hãy thử lại.",
  );
  if (token && !prior?.identity && channel.platform === "Zalo OA") {
    requireThat(
      !posts(false).some(
        (p) =>
          ["scheduled", "sending"].includes(p.status) &&
          p.channels.includes(id),
      ),
      "Xác minh OA cũ hoặc hủy lịch trước khi thay token chưa xác định OA.",
    );
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    if (token) rotateToken(id, token);
    db.prepare("INSERT OR REPLACE INTO checks VALUES(?,?)").run(
      id,
      JSON.stringify(result),
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return result;
}
