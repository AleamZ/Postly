import { requireThat } from "./db.js";
import { bearer, json } from "./providers.js";
import { setTimeout as delay } from "node:timers/promises";

const published = { status: "published", message: "Đã đăng" };
export async function publishSocial(
  { text, image },
  { provider, target, token },
  bytes,
  request,
) {
  const headers = bearer(token);
  const post = (url, data) =>
    json(request, url, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
  if (provider === "tiktok") {
    const result = await post(
      "https://open.tiktokapis.com/v2/post/publish/content/init/",
      {
        post_info: {
          title: text.split("\n")[0].slice(0, 90),
          description: text,
        },
        source_info: {
          source: "PULL_FROM_URL",
          photo_cover_index: 0,
          photo_images: [image],
        },
        post_mode: "MEDIA_UPLOAD",
        media_type: "PHOTO",
      },
    );
    requireThat(result.data?.publish_id, "TikTok chưa tiếp nhận ảnh.");
    return {
      status: "accepted",
      message: "Mở thông báo trong hộp thư TikTok để hoàn tất đăng ảnh.",
    };
  }
  if (provider === "google") {
    const body = { snippet: { channelId: target, textDisplay: text } };
    if (bytes) {
      const { imageUploadToken } = await json(
        request,
        "https://youtube.googleapis.com/upload/youtube/v3/posts/image?channelId=" +
          encodeURIComponent(target),
        {
          method: "POST",
          headers: { ...headers, "Content-Type": "image/jpeg" },
          body: bytes,
        },
      );
      requireThat(imageUploadToken, "Không thể tải ảnh lên YouTube.");
      body.attachments = {
        imageAttachments: [{ uploadToken: imageUploadToken }],
      };
    }
    const result = await post(
      "https://youtube.googleapis.com/youtube/v3/posts?part=id,snippet" +
        (bytes ? ",attachments" : ""),
      body,
    );
    requireThat(result.id, "Không có ID bài YouTube.");
    return published;
  }
  if (provider === "x") {
    const body = { text };
    if (bytes) {
      requireThat(bytes.length <= 5 * 1024 * 1024, "Ảnh vượt giới hạn X.");
      const { data } = await post("https://api.x.com/2/media/upload", {
        media: Buffer.from(bytes).toString("base64"),
        media_category: "tweet_image",
        media_type: "image/jpeg",
      });
      requireThat(data?.id, "Không tải được ảnh lên X.");
      body.media = { media_ids: [data.id] };
    }
    const result = await post("https://api.x.com/2/tweets", body);
    requireThat(result.data?.id, "Không có ID bài X.");
    return published;
  }
  if (provider === "threads") {
    const base = "https://graph.threads.com/v1.0/";
    const send = (endpoint, params) =>
      json(request, base + target + "/" + endpoint, {
        method: "POST",
        headers,
        body: new URLSearchParams(params),
      });
    const { id } = await send("threads", {
      text,
      media_type: image ? "IMAGE" : "TEXT",
      ...(image ? { image_url: image } : {}),
    });
    requireThat(id, "Không tạo được nội dung Threads.");
    for (let i = 0; i < 10; i++) {
      const { status } = await json(
        request,
        base + encodeURIComponent(id) + "?fields=status",
        { headers },
      );
      if (status === "FINISHED") {
        const result = await send("threads_publish", { creation_id: id });
        requireThat(result.id, "Không có ID bài Threads.");
        return published;
      }
      requireThat(status === "IN_PROGRESS", "Threads không xử lý được bài.");
      await delay(3000);
    }
    throw Error("Threads xử lý quá lâu.");
  }
  if (provider === "linkedin") {
    const author = "urn:li:person:" + target;
    const content = { shareCommentary: { text }, shareMediaCategory: "NONE" };
    const base = "https://api.linkedin.com/v2/";
    if (bytes) {
      const { value } = await post(base + "assets?action=registerUpload", {
        registerUploadRequest: {
          owner: author,
          recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
          serviceRelationships: [
            {
              relationshipType: "OWNER",
              identifier: "urn:li:userGeneratedContent",
            },
          ],
        },
      });
      const url = new URL(
        value.uploadMechanism[
          "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"
        ].uploadUrl,
      );
      requireThat(
        url.protocol === "https:" && url.hostname.endsWith(".linkedin.com"),
        "Địa chỉ tải ảnh LinkedIn không hợp lệ.",
      );
      const upload = await request(url, {
        method: "PUT",
        headers: { ...headers, "Content-Type": "image/jpeg" },
        body: bytes,
        redirect: "error",
        signal: AbortSignal.timeout(30000),
      });
      requireThat(upload.ok && value.asset, "Không tải được ảnh lên LinkedIn.");
      content.shareMediaCategory = "IMAGE";
      content.media = [{ status: "READY", media: value.asset }];
    }
    const res = await request(base + "ugcPosts", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(30000),
      headers: {
        ...headers,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify({
        author,
        lifecycleState: "PUBLISHED",
        specificContent: { "com.linkedin.ugc.ShareContent": content },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      }),
    });
    requireThat(res.status === 201, "HTTP " + res.status);
    return published;
  }
  throw Error("Kênh không hỗ trợ đăng trực tiếp.");
}
