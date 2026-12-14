import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Copy,
  Settings2,
  Download,
  Check,
  ChevronRight,
} from "lucide-react";
import { Brand } from "./icons";
import { api } from "./api";
import "./login.css";

const portals = {
  meta: [
    "Facebook",
    "https://developers.facebook.com/apps/",
    "Facebook Login và quyền pages_show_list, pages_read_engagement. Thêm pages_manage_posts để đăng lên Trang, hoặc instagram_basic và instagram_content_publish cho Instagram.",
  ],
  instagram: [
    "Instagram",
    "https://developers.facebook.com/apps/",
    "Instagram API with Instagram Login, quyền instagram_business_basic và instagram_business_content_publish. Dùng Instagram App ID và Instagram App Secret.",
  ],
  zalo: [
    "Zalo",
    "https://developers.zalo.me/",
    "Cấu hình ủy quyền Official Account và cấp quyền đọc thông tin OA, tạo bài viết.",
  ],
  tiktok: [
    "TikTok",
    "https://developers.tiktok.com/apps/",
    "Bật Login Kit và Content Posting API, thêm user.info.basic và video.upload. Dùng Client key và Client secret.",
  ],
  threads: [
    "Threads",
    "https://developers.facebook.com/apps/",
    "Thêm Threads API, cấp threads_basic và threads_content_publish. Dùng Threads App ID và Threads App Secret.",
  ],
  google: [
    "Google",
    "https://console.cloud.google.com/apis/credentials",
    "Bật YouTube Data API, tạo OAuth client loại Web application. Dự án cần được Google cấp quyền thử nghiệm YouTube Posts.",
  ],
  x: [
    "X",
    "https://console.x.com/",
    "Chọn Web App, OAuth 2.0 và quyền đọc, ghi, tải ảnh. Dùng OAuth Client ID và Client Secret.",
  ],
  linkedin: [
    "LinkedIn",
    "https://www.linkedin.com/developers/apps",
    "Thêm Sign In with LinkedIn using OpenID Connect và Share on LinkedIn để cấp openid, profile, w_member_social.",
  ],
};
const hints = {
  Facebook: "Chọn một hoặc nhiều Trang Facebook bạn quản lý.",
  Instagram: "Chọn tài khoản Instagram Business hoặc Creator.",
  "Zalo OA": "Đăng nhập Zalo và chọn Official Account bạn quản lý.",
  TikTok:
    "Gửi ảnh từ tên miền đã xác minh tới hộp thư TikTok. Bạn hoàn tất bài đăng trong ứng dụng TikTok.",
  Threads: "Đăng văn bản hoặc đính kèm ảnh qua đường dẫn HTTPS.",
  LinkedIn: "Chia sẻ bài công khai trên trang cá nhân LinkedIn.",
  YouTube:
    "Kết nối kênh bằng Google. Đăng bài cộng đồng chỉ dành cho dự án được duyệt tham gia YouTube Posts.",
  X: "Đăng bài và ảnh với tài khoản X. API có thể phát sinh phí.",
};
async function login(endpoint, data) {
  const r = await fetch(
    "/oauth/" + endpoint,
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (!r.ok) throw Error(result.error || "Không thể bắt đầu đăng nhập.");
  return result;
}
export async function begin(provider, platform, channelId) {
  const { url } = await login("start", { provider, platform, channelId });
  location.assign(url);
}
export const onReturn = new URLSearchParams(location.search).get("login");
export function Selection({ run, refresh, busy, notify }) {
  const [pending, set] = useState(null),
    [keys, select] = useState([]);
  useEffect(() => {
    if (!onReturn || !location.search.includes("login=")) return;
    if (onReturn !== "return") {
      set({
        error: "Phiên không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
      });
      return;
    }
    login("pending")
      .then((result) => {
        set(result);
        if (result.choices?.length === 1) select([result.choices[0].key]);
      })
      .catch((e) => set({ error: e.message }));
  }, []);
  if (!pending) return null;
  function clear() {
    set(null);
    history.replaceState(null, "", "/#channels");
  }
  return (
    <section className="stack pickAccounts">
      <h2>
        {pending.error ? "Chưa thể kết nối" : "Chọn kênh " + pending.platform}
      </h2>
      {pending.error ? (
        <p role="alert">{pending.error}</p>
      ) : (
        <>
          <p>
            {pending.channelId
              ? "Chọn đúng tài khoản cũ để giữ lịch đăng."
              : "Postly chỉ lưu những kênh bạn chọn."}
          </p>
          {pending.choices.map((c) => (
            <button
              key={c.key}
              aria-pressed={keys.includes(c.key)}
              className={
                "border choice " + (keys.includes(c.key) ? "selected" : "")
              }
              onClick={() =>
                select(
                  keys.includes(c.key)
                    ? keys.filter((k) => k !== c.key)
                    : pending.channelId
                      ? [c.key]
                      : [...keys, c.key],
                )
              }
            >
              <Brand name={pending.platform} size={24} />
              <span className="grow">
                {c.name}
                <small>ID {c.target}</small>
              </span>
              {keys.includes(c.key) && <Check size={16} />}
            </button>
          ))}
          <button
            className="primary"
            disabled={busy || keys.length === 0}
            onClick={() =>
              run(async () => {
                await login("finish", { keys });
                clear();
                await refresh();
                notify("Đã kết nối " + keys.length + " kênh");
              })
            }
          >
            Kết nối {keys.length} kênh
          </button>
        </>
      )}
      <button
        className="border"
        disabled={busy}
        onClick={() =>
          run(async () => {
            if (onReturn === "return") await login("cancel", {});
            clear();
          })
        }
      >
        {pending.error ? "Quay lại" : "Hủy"}
      </button>
    </section>
  );
}

function Config({
  provider,
  platform,
  info,
  run,
  busy,
  refresh,
  notify,
  close,
  connect,
}) {
  const [external, toggle] = useState(info.redirect !== info.local);
  const [name, url, permissions] = portals[provider];
  return (
    <form
      className="setup stack"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        run(async () => {
          await login("config", {
            provider,
            ...Object.fromEntries(new FormData(form)),
          });
          await refresh();
          close();
          if (connect) return begin(provider, platform);
          notify("Đã lưu cấu hình. Bạn có thể đăng nhập ngay.");
        });
      }}
    >
      <div>
        <h3>Thiết lập ứng dụng {name}</h3>
        <p>
          Tạo ứng dụng của bạn trên {name} và cấu hình một lần trên máy này.{" "}
          {permissions}
        </p>
        <a target="_blank" rel="noreferrer" href={url}>
          Mở trang nhà phát triển <ArrowUpRight size={15} />
        </a>
      </div>
      <div>
        <h3>Địa chỉ chuyển hướng OAuth</h3>
        <div className="row callback">
          <code>{info.local}</code>
          <button
            type="button"
            className="icon"
            title="Sao chép địa chỉ cục bộ"
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(info.local);
                notify("Đã sao chép");
              })
            }
          >
            <Copy size={16} />
          </button>
        </div>
        <p>
          Đăng ký địa chỉ trên nếu nền tảng cho phép localhost. Với nền tảng yêu
          cầu HTTPS, dùng trang chuyển tiếp của bạn.
        </p>
      </div>
      <label className="row">
        <input
          type="checkbox"
          checked={external}
          onChange={(e) => toggle(e.target.checked)}
        />
        Dùng địa chỉ HTTPS riêng
      </label>
      {external && (
        <div className="stack">
          <a href={"/oauth/relay/" + provider} download>
            <Download size={16} />
            Tải trang chuyển tiếp {name}
          </a>
          <p>
            Đặt tệp trên tên miền HTTPS bạn kiểm soát, sau đó đăng ký URL của
            tệp với nền tảng. Chỉ đưa tệp HTML này lên mạng. Mở Postly bằng cùng
            địa chỉ máy cục bộ khi đăng nhập.
          </p>
          <label>
            URL chuyển tiếp đã đăng ký
            <input
              name="redirect"
              type="url"
              required
              defaultValue={info.redirect !== info.local ? info.redirect : ""}
              placeholder={"https://example.com/postly-" + provider + ".html"}
            />
          </label>
        </div>
      )}
      <label>
        {provider === "tiktok" ? "Client key" : "App ID / Client ID"}
        <input name="id" autoComplete="off" required defaultValue={info.id} />
      </label>
      <label>
        App Secret / Client Secret
        <input
          type="password"
          name="appSecret"
          autoComplete="new-password"
          required={!info.ready}
          placeholder={
            info.ready
              ? "Để trống để giữ khóa hiện tại"
              : "Khóa bí mật của ứng dụng"
          }
        />
      </label>
      {provider === "meta" && (
        <label>
          Configuration ID (nếu dùng Facebook Login for Business)
          <input
            name="configId"
            inputMode="numeric"
            defaultValue={info.configId}
          />
        </label>
      )}
      <div className="row end">
        <button type="button" className="border" onClick={close}>
          Hủy
        </button>
        <button disabled={busy} className="primary">
          {connect ? "Lưu và đăng nhập" : "Lưu cấu hình"}
        </button>
      </div>
    </form>
  );
}
export function SignIn({ platform, provider, ctx, alternate }) {
  const [edit, setEdit] = useState(null);
  const { run, busy, data } = ctx;
  const info = data.providers[provider];
  const [label] = portals[provider];
  const action = info.ready ? "Đăng nhập bằng " + label : "Thiết lập " + label;
  return (
    <div className={"stack signin " + (alternate ? "alternate" : "")}>
      {!alternate && (
        <div className="row intro">
          <Brand size={34} name={platform} />
          <div>
            <h3>{platform}</h3>
            <p>{hints[platform]}</p>
          </div>
        </div>
      )}
      {alternate && <p>Hoặc dùng Trang Facebook đã liên kết với Instagram</p>}
      <button
        className="primary loginButton"
        aria-label={action}
        disabled={busy}
        onClick={() =>
          info.ready ? run(() => begin(provider, platform)) : setEdit("connect")
        }
      >
        <Brand name={provider === "meta" ? "Facebook" : platform} size={21} />
        {action}
        <ChevronRight size={16} />
      </button>
      <div className="row spread wrap">
        <small className="row">
          <i className={info.ready ? "published" : "draft"} />
          {info.ready ? "Đã cấu hình ứng dụng" : "Cần thiết lập lần đầu"}
        </small>
        <button
          className="configButton"
          onClick={() => setEdit(edit ? null : "config")}
        >
          <Settings2 size={15} />
          {edit ? "Thu gọn" : "Cấu hình OAuth"}
        </button>
      </div>
      {edit && (
        <Config
          provider={provider}
          platform={platform}
          connect={edit === "connect"}
          info={info}
          {...ctx}
          close={() => setEdit(null)}
        />
      )}
    </div>
  );
}
export function Telegram({ ctx }) {
  const { run, busy, refresh, open, switchMode, manage, notify, data } = ctx;
  return (
    <form
      className="stack signin"
      onSubmit={(e) => {
        e.preventDefault();
        const body = Object.fromEntries(new FormData(e.currentTarget));
        run(async () => {
          await api("telegram", body);
          await refresh();
          open("");
          if (!manage) switchMode(false, 4);
          notify("Đã kết nối Telegram");
        });
      }}
    >
      <h3>Thêm kênh Telegram</h3>
      <p>
        Postly đăng qua bot quản trị. Thêm bot vào kênh và cấp quyền đăng tin.
        Bạn có thể dùng cùng bot cho nhiều kênh.
      </p>
      {!data.telegram && (
        <label>
          Khóa bot dùng chung (thiết lập một lần)
          <input
            required
            name="bot"
            type="password"
            autoComplete="new-password"
          />
        </label>
      )}
      <label>
        Tên kênh hoặc Chat ID
        <input name="target" placeholder="@kenhcuaban" required />
      </label>
      <button className="primary" disabled={busy}>
        Kiểm tra và kết nối
      </button>
    </form>
  );
}
