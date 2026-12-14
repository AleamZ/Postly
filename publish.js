import { db, posts, putPost, readMedia, requireThat, getPost } from "./db.js";
import { credentials } from "./providers.js";
import { isBrowser, publishBrowser } from "./browser.js";
import { publishSocial } from "./social.js";
import { stamp, personal } from "./shared.js";

export async function deliver(p, c, request = fetch) {
  if (p.facebookOnlyMe)
    requireThat(
      p.targets?.length === 1 &&
        c.platform === "Facebook cá nhân" &&
        isBrowser(c.id),
      "Sai kênh riêng tư.",
    );
  if (isBrowser(c.id)) return publishBrowser(p, c.id);
  const auth = await credentials(c.id, request);
  const { target, token } = auth;
  const bytes = p.image.startsWith("/") ? readMedia(p.image) : null;
  if (auth.provider && !["meta", "zalo", "instagram"].includes(auth.provider))
    return publishSocial(p, auth, bytes, request);
  const image = bytes ? new Blob([bytes], { type: "image/jpeg" }) : p.image;
  let url,
    body,
    headers = {},
    accepted = false;
  function json(value) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(value);
  }
  function multipart(values) {
    body = new FormData();
    for (const [k, v] of Object.entries(values))
      if (v instanceof Blob) body.append(k, v, "post.jpg");
      else body.append(k, v);
  }
  if (c.platform === "Facebook") {
    url =
      "https://graph.facebook.com/" +
      (process.env.META_VERSION || "v27.0") +
      "/" +
      target +
      (image ? "/photos" : "/feed");
    headers.Authorization = "Bearer " + token;
    multipart(
      image
        ? { caption: p.text, [bytes ? "source" : "url"]: image }
        : { message: p.text },
    );
  } else if (c.platform === "Instagram") {
    const base =
      (auth.provider === "instagram"
        ? "https://graph.instagram.com/"
        : "https://graph.facebook.com/") +
      (process.env.META_VERSION || "v27.0") +
      "/";
    headers.Authorization = "Bearer " + token;
    const call = async (endpoint, params) => {
      const response = await request(base + endpoint, {
        headers,
        redirect: "error",
        signal: AbortSignal.timeout(25000),
        ...(params
          ? { method: "POST", body: new URLSearchParams(params) }
          : {}),
      });
      requireThat(response.ok, "HTTP " + response.status);
      return response.json();
    };
    const container = await call(target + "/media", {
      image_url: image,
      caption: p.text,
    });
    requireThat(/^\d+$/.test(container.id), "Thiếu mã ảnh Instagram");
    for (let i = 0; i < 10; i++) {
      const { status_code } = await call(container.id + "?fields=status_code");
      if (status_code === "FINISHED") {
        const result = await call(target + "/media_publish", {
          creation_id: container.id,
        });
        requireThat(result.id, "Thiếu mã bài Instagram");
        return { status: "published", message: "Đã đăng" };
      }
      requireThat(status_code === "IN_PROGRESS", "Ảnh Instagram không hợp lệ");
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    throw Error("Instagram xử lý quá lâu");
  } else if (c.platform === "Telegram") {
    url =
      "https://api.telegram.org/bot" +
      token +
      "/" +
      (image ? "sendPhoto" : "sendMessage");
    multipart({
      chat_id: target,
      ...(image ? { caption: p.text, photo: image } : { text: p.text }),
    });
  } else if (c.platform === "Zalo OA") {
    url = "https://openapi.zalo.me/v2.0/article/create";
    headers.access_token = token;
    json({
      type: "normal",
      author: c.name,
      title: p.text.split("\n")[0].slice(0, 150),
      description: p.text.slice(0, 300),
      cover: { cover_type: "photo", photo_url: image, status: "show" },
      body: [{ type: "text", content: p.text }],
      status: "show",
      comment: "show",
    });
    accepted = true;
  } else {
    url = target;
    if (token) headers.Authorization = "Bearer " + token;
    headers["Idempotency-Key"] = p.id + "-" + c.id;
    json({
      postId: p.id,
      channelId: c.id,
      platform: c.platform,
      account: c.name,
      text: p.text,
      image: bytes
        ? "data:image/jpeg;base64," + Buffer.from(bytes).toString("base64")
        : image,
      scheduledAt: p.time + "+07:00",
    });
    accepted = true;
  }
  const res = await request(url, {
    method: "POST",
    headers,
    body,
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  requireThat(res.ok, "HTTP " + res.status);
  if (
    c.platform === "Facebook" ||
    c.platform === "Telegram" ||
    c.platform === "Zalo OA"
  ) {
    const data = await res.json();
    if (c.platform === "Telegram")
      requireThat(
        data.ok && data.result?.message_id,
        "Telegram từ chối yêu cầu",
      );
    if (c.platform === "Facebook")
      requireThat(data.id || data.post_id, "Thiếu mã bài viết");
    if (c.platform === "Zalo OA")
      requireThat(data.error === 0, "Zalo OA trả mã " + Number(data.error));
  }
  return {
    status: accepted ? "accepted" : "published",
    message: accepted ? "Đã tiếp nhận, kiểm tra trên nền tảng" : "Đã đăng",
  };
}
export async function tick(request = fetch) {
  for (const demo of [true, false]) {
    for (const p of posts(demo).filter(
      (p) => p.status === "scheduled" && p.time <= stamp(),
    )) {
      if (
        !db
          .prepare(
            "UPDATE posts SET doc=json_set(doc,'$.status','sending') WHERE id=? AND doc=?",
          )
          .run(p.id, JSON.stringify(p)).changes
      )
        continue;
      p.status = "sending";
      p.results = {};
      for (const c of p.targets || []) {
        try {
          p.results[c.id] = demo
            ? { status: "published", message: "Mô phỏng" }
            : await deliver(p, c, request);
        } catch (e) {
          p.results[c.id] = {
            status: "failed",
            message: /^(HTTP \d+|Zalo OA trả mã -?\d+)$/.test(e.message)
              ? e.message
              : "Không xác nhận được. Kiểm tra kênh trước khi gửi lại.",
          };
        }
        putPost(p);
      }
      p.status = totalStatus(p);
      putPost(p);
    }
  }
}
function totalStatus(p) {
  const results = Object.values(p.results);
  for (const status of ["manual", "failed", "accepted"])
    if (results.some((r) => r.status === status)) return status;
  return "published";
}
export function manualPost(postId, channelId) {
  const p = typeof postId === "string" && getPost(postId);
  const c = p?.targets?.find((c) => c.id === channelId);
  requireThat(
    p &&
      !p.demo &&
      p.status === "manual" &&
      c &&
      personal.includes(c.platform) &&
      p.results?.[channelId]?.status === "manual",
    "Bài này không còn chờ xác nhận trên kênh đó.",
  );
  return p;
}
export function markPosted(postId, channelId) {
  const p = manualPost(postId, channelId);
  p.results[channelId] = {
    status: "published",
    message: "Bạn xác nhận đã đăng.",
    confirmedAt: stamp(),
  };
  p.status = totalStatus(p);
  putPost(p);
  return p;
}
export function recover() {
  for (const p of posts(false).filter((p) => p.status === "sending")) {
    putPost({
      ...p,
      status: "failed",
      error: "Máy chủ dừng giữa lúc gửi. Kiểm tra từng kênh trước khi gửi lại.",
    });
  }
}
