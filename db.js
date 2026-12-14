import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  randomUUID,
  randomBytes,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { z } from "zod";
import sharp from "sharp";
import {
  demoChannels,
  demoPosts,
  platforms,
  stamp,
  direct,
  supportsPersonalPost,
  photos,
} from "./shared.js";
export const root = fileURLToPath(new URL(".", import.meta.url));
if (existsSync(path.join(root, ".env")))
  process.loadEnvFile(path.join(root, ".env"));
export const dir = process.env.POSTLY_DIR || path.join(root, ".data");
mkdirSync(dir, { recursive: true, mode: 0o700 });
const keyPath = path.join(dir, "key");
if (!existsSync(keyPath))
  writeFileSync(keyPath, randomBytes(32), { flag: "wx", mode: 0o600 });
const key = readFileSync(keyPath);
export function encrypt(obj) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([c.update(JSON.stringify(obj)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]);
}
export function decrypt(bytes) {
  const d = createDecipheriv("aes-256-gcm", key, bytes.slice(0, 12));
  d.setAuthTag(bytes.slice(12, 28));
  return JSON.parse(
    Buffer.concat([d.update(bytes.slice(28)), d.final()]).toString(),
  );
}
export const db = new DatabaseSync(path.join(dir, "postly.sqlite"));
db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS channels(id TEXT PRIMARY KEY,name TEXT,platform TEXT,secret BLOB);
CREATE TABLE IF NOT EXISTS posts(id TEXT PRIMARY KEY, demo INT, doc TEXT);
CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, demo INT, bytes BLOB);
CREATE TABLE IF NOT EXISTS settings(id TEXT PRIMARY KEY, value TEXT);`);
export const getSetting = (id) =>
  db.prepare("SELECT value FROM settings WHERE id=?").get(id)?.value;
export const setSetting = (id, v) =>
  db.prepare("INSERT OR REPLACE INTO settings VALUES(?,?)").run(id, v);
export const getPost = (id) =>
  JSON.parse(
    db.prepare("SELECT doc FROM posts WHERE id=?").get(id)?.doc || "null",
  );
export const putPost = (p) =>
  db
    .prepare("INSERT OR REPLACE INTO posts VALUES(?,?,?)")
    .run(p.id, +p.demo, JSON.stringify(p));
db.exec("BEGIN IMMEDIATE");
if (!getSetting("initialized")) {
  demoPosts().forEach(putPost);
  setSetting("initialized", "1");
}
db.exec("COMMIT");
export const channels = (demo) =>
  demo
    ? demoChannels
    : db.prepare("SELECT id,name,platform FROM channels").all();
export const secret = (id) =>
  decrypt(db.prepare("SELECT secret FROM channels WHERE id=?").get(id).secret);
db.exec(
  "CREATE TABLE IF NOT EXISTS checks(channel TEXT PRIMARY KEY, result TEXT)",
);
export function saveLogin(channel, expectedId) {
  const { platform, target, name, provider, token } = channel;
  requireThat(
    provider && token && target && name,
    "Thiếu thông tin tài khoản.",
  );
  const candidates = channels(false).filter((c) => c.platform === platform);
  const matches = candidates.filter((c) => {
    const s = secret(c.id);
    if (s.provider && s.provider !== provider) return false;
    if (platform === "Zalo OA" && !s.provider) {
      const row = db
        .prepare("SELECT result FROM checks WHERE channel=?")
        .get(c.id);
      return row && JSON.parse(row.result).identity === target;
    }
    return s.target === target;
  });
  const old = expectedId
    ? matches.find((c) => c.id === expectedId)
    : matches[0];
  requireThat(
    !expectedId || old,
    "Tài khoản vừa chọn khác kênh cần kết nối lại.",
  );
  const id = old?.id || randomUUID();
  const display = old?.name || name.slice(0, 50);
  db.prepare("INSERT OR REPLACE INTO channels VALUES(?,?,?,?)").run(
    id,
    display,
    platform,
    encrypt(channel),
  );
  db.prepare("INSERT OR REPLACE INTO checks VALUES(?,?)").run(
    id,
    JSON.stringify({
      at: stamp(),
      identity: target,
      name,
      ok: true,
      note:
        "Đã cấp quyền qua " +
        (provider === "meta" ? "Facebook" : platform) +
        ". Nền tảng kiểm tra bài khi đăng.",
    }),
  );
  return id;
}
export function updateGrant(id, previous, next) {
  const current = secret(id);
  requireThat(
    current.token === previous.token && current.refresh === previous.refresh,
    "Kênh đã kết nối lại.",
  );
  db.prepare("UPDATE channels SET secret=? WHERE id=?").run(encrypt(next), id);
}
export function loginInfo() {
  return Object.fromEntries(
    channels(false).map(({ id }) => {
      const { provider, expiresAt, refresh, browser } = secret(id);
      return [
        id,
        provider
          ? {
              provider,
              ...(provider === "browser" && browser ? { browser } : {}),
              expiresAt,
              renewable:
                !!refresh || provider === "threads" || provider === "instagram",
            }
          : null,
      ];
    }),
  );
}
export function rotateToken(id, token) {
  db.prepare("UPDATE channels SET secret=? WHERE id=?").run(
    encrypt({ ...secret(id), token }),
    id,
  );
}
export function requireThat(check, msg) {
  if (!check) throw new Error(msg);
}
export const posts = (demo) =>
  db
    .prepare("SELECT doc FROM posts WHERE demo=?")
    .all(+demo)
    .map((x) => JSON.parse(x.doc))
    .sort((a, b) => a.time.localeCompare(b.time));
export const library = (demo) =>
  db
    .prepare("SELECT id FROM media WHERE demo=? ORDER BY rowid DESC")
    .all(+demo)
    .map((x) => x.id)
    .concat(demo ? photos : []);
export const readMedia = (id) =>
  photos.includes(id)
    ? readFileSync(path.join(root, "public", id))
    : db.prepare("SELECT bytes FROM media WHERE id=?").get(id)?.bytes;
export async function storeImage(data, demo = false) {
  requireThat(
    typeof data === "string" && data.length < 11500000,
    "Ảnh tối đa 8 MB.",
  );
  const input = Buffer.from(data.split(",").at(-1), "base64");
  requireThat(input.length <= 8388608, "Ảnh tối đa 8 MB.");
  const img = sharp(input, { limitInputPixels: 40000000 });
  const meta = await img.metadata();
  requireThat(
    ["png", "webp", "jpeg"].includes(meta.format),
    "Chọn ảnh JPG, PNG hoặc WebP.",
  );
  const bytes = await img
    .rotate()
    .resize(2048, 2048, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 90 })
    .toBuffer();
  const id = "/media/" + randomUUID();
  db.prepare("INSERT INTO media VALUES(?,?,?)").run(id, +demo, bytes);
  return id;
}
export const httpsUrl = z
  .string()
  .url()
  .max(2048)
  .refine(
    (v) =>
      v.startsWith("https://") && !new URL(v).username && !new URL(v).password,
  );
export function addChannel(input) {
  const { platform, name, token, target } = z
    .object({
      platform: z.enum(platforms),
      name: z.string().trim().min(1).max(50),
      token: z.string().trim().max(4096),
      target: z.string().trim().max(2048),
    })
    .parse(input);
  if (direct.includes(platform)) requireThat(token, "Nhập token của kênh.");
  if (["Facebook", "Instagram"].includes(platform))
    requireThat(/^\d+$/.test(target), "ID tài khoản phải là số.");
  if (platform === "Telegram")
    requireThat(
      /^(@\w+|-?\d+)$/.test(target) && /^\d+:[\w-]+$/.test(token),
      "Kiểm tra Chat ID và Bot token.",
    );
  if (!direct.includes(platform))
    requireThat(httpsUrl.safeParse(target).success, "Cần URL webhook HTTPS.");
  const id = randomUUID();
  db.prepare("INSERT INTO channels VALUES(?,?,?,?)").run(
    id,
    name,
    platform,
    encrypt({ token, target }),
  );
  return id;
}
export function removeChannel(id) {
  requireThat(
    !posts(false).some(
      (p) =>
        ["scheduled", "sending"].includes(p.status) && p.channels.includes(id),
    ),
    "Hãy hủy lịch trên kênh này trước.",
  );
  db.prepare("DELETE FROM channels WHERE id=?").run(id);
  for (const p of posts(false).filter(
    (p) => p.status === "draft" && p.channels.includes(id),
  )) {
    p.channels = p.channels.filter((cid) => cid !== id);
    p.targets = p.targets?.filter((c) => c.id !== id);
    putPost(p);
  }
}
export const draftSchema = {
  text: z.string().trim().min(1).max(10000),
  time: z
    .string()
    .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    .refine(
      (v) =>
        Number.isFinite(Date.parse(v + "Z")) &&
        new Date(v + "Z").toISOString().slice(0, 16) === v,
    )
    .optional(),
  channels: z.array(z.string()).max(30).default([]),
  image: z.string().max(2048).default(""),
  imagePrompt: z.string().max(5000).default(""),
};
export function save(input, demo = false, action = "draft") {
  const p = z.object(draftSchema).parse(input);
  p.channels = [...new Set(p.channels)];
  const old = input.id && getPost(input.id);
  if (input.id)
    requireThat(
      old && old.demo === demo && ["scheduled", "draft"].includes(old.status),
      "Bài đã thay đổi. Vui lòng tải lại.",
    );
  const targets = channels(demo).filter((c) => p.channels.includes(c.id));
  if (input.facebookOnlyMe !== undefined || old?.facebookOnlyMe) {
    requireThat(
      typeof input.facebookOnlyMe === "boolean",
      "Xác nhận lại chế độ Chỉ mình tôi.",
    );
    if (input.facebookOnlyMe) {
      requireThat(
        !demo &&
          p.channels.length === 1 &&
          targets[0]?.platform === "Facebook cá nhân" &&
          secret(targets[0].id).provider === "browser",
        "Chỉ mình tôi cần đúng một kênh Facebook cá nhân.",
      );
      p.facebookOnlyMe = true;
    }
  }
  if (
    !demo &&
    input.autoPersonal === true &&
    targets.some((c) => supportsPersonalPost(c.platform))
  )
    p.autoPersonal = true;
  requireThat(targets.length === p.channels.length, "Kênh không còn kết nối.");
  requireThat(
    !p.image ||
      library(demo).includes(p.image) ||
      httpsUrl.safeParse(p.image).success,
    "Hãy chọn ảnh trong thư viện hoặc URL HTTPS.",
  );
  if (action !== "draft") {
    requireThat(targets.length, "Chọn ít nhất một kênh.");
    if (!demo)
      for (const c of targets) {
        const { provider, expiresAt, refresh } = secret(c.id);
        if (!provider) continue;
        if (provider === "browser") {
          if (c.platform === "Instagram cá nhân") {
            requireThat(p.image, "Instagram cá nhân cần ảnh từ thư viện.");
            requireThat(
              p.text.length <= 2200,
              "Chú thích Instagram tối đa 2.200 ký tự.",
            );
          }
          requireThat(
            !p.image || p.image.startsWith("/media/"),
            "Kênh trình duyệt cần ảnh từ thư viện hoặc máy tính.",
          );
          if (c.platform === "Zalo OA") {
            requireThat(p.image, "Chọn ảnh bìa cho bài viết Zalo OA.");
            requireThat(
              p.text.split("\n")[0].trim().length <= 150,
              "Dòng đầu làm tiêu đề Zalo OA, tối đa 150 ký tự.",
            );
          }
        }
        requireThat(
          !expiresAt || expiresAt > Date.now() || refresh,
          "Hãy đăng nhập lại " + c.name + " trước khi đăng.",
        );
        if (provider === "tiktok")
          requireThat(
            p.image.startsWith("https://") && p.text.length <= 4000,
            "TikTok cần ảnh HTTPS trên tên miền đã xác minh và nội dung tối đa 4.000 ký tự.",
          );
        if (provider === "threads")
          requireThat(
            (!p.image || p.image.startsWith("https://")) &&
              [...p.text].length <= 500,
            "Threads hỗ trợ tối đa 500 ký tự và ảnh từ URL HTTPS.",
          );
        if (provider === "linkedin")
          requireThat(
            p.text.length <= 3000 && !p.image.startsWith("https://"),
            "LinkedIn hỗ trợ tối đa 3.000 ký tự và ảnh tải lên từ thư viện.",
          );
        if (provider === "x")
          requireThat(
            !p.image.startsWith("https://"),
            "Với X, hãy chọn ảnh từ thư viện hoặc tải ảnh lên.",
          );
        if (provider === "google")
          requireThat(
            !p.image.startsWith("https://"),
            "Với YouTube, hãy chọn ảnh từ thư viện hoặc tải ảnh lên.",
          );
      }
    if (
      !demo &&
      targets.some(
        (c) => c.platform === "Zalo OA" && secret(c.id).provider !== "browser",
      )
    )
      requireThat(
        p.image.startsWith("https://"),
        "Zalo OA cần URL ảnh bìa HTTPS công khai, tối đa 1 MB.",
      );
    if (!demo && targets.some((c) => c.platform === "Instagram")) {
      requireThat(
        p.image.startsWith("https://"),
        "Instagram cần URL ảnh JPEG công khai qua HTTPS.",
      );
      requireThat(
        p.text.length <= 2200,
        "Nội dung Instagram tối đa 2.200 ký tự.",
      );
    }
    if (!demo && targets.some((c) => c.platform === "Telegram"))
      requireThat(
        p.text.length <= (p.image ? 1024 : 4096),
        "Nội dung vượt giới hạn Telegram.",
      );
    if (action === "scheduled")
      requireThat(p.time > stamp(), "Chọn giờ đăng trong tương lai.");
  }
  p.time = action === "now" ? stamp() : p.time || stamp();
  Object.assign(p, {
    id: old?.id || randomUUID(),
    demo,
    status: action === "draft" ? "draft" : "scheduled",
    targets,
  });
  putPost(p);
  return p;
}
