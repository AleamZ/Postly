import React, { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Monitor,
  RotateCw,
  Copy,
  Link2,
} from "lucide-react";
import { Brand } from "./icons";
import { api } from "./api";
import { SignIn } from "./login";
import { personal } from "../shared";
import "./browser.css";

const caption = (platform) =>
  platform === "Facebook" ? "Facebook Page" : platform;
const instructions = {
  "Facebook cá nhân":
    "Chọn hồ sơ cá nhân, mở trang của bạn có nút Chỉnh sửa trang cá nhân.",
  "Zalo cá nhân":
    "Quét mã QR trên Zalo Web. Bấm ảnh đại diện ở góc trái để hiện tên của bạn.",
  "Instagram cá nhân":
    "Mở Trang cá nhân của bạn, nơi có nút Chỉnh sửa trang cá nhân.",
  "TikTok cá nhân": "Mở Hồ sơ của bạn, nơi có nút Sửa hồ sơ.",
  Facebook: "Chọn đúng Trang, sau đó mở Trang chủ Meta Business Suite.",
  "Zalo OA": "Chọn đúng OA, sau đó mở Nội dung → Danh sách bài viết.",
};
const hints = {
  "Facebook cá nhân":
    "Soạn bài trên tường của bạn. Chọn duyệt trước hoặc tự đăng theo lịch.",
  "Instagram cá nhân":
    "Đăng một ảnh kèm chú thích. Chọn duyệt trước hoặc tự đăng theo lịch.",
  "TikTok cá nhân":
    "Đăng nhập TikTok Web. Đến giờ hẹn, hoàn tất trong TikTok Studio hoặc đăng ảnh bằng ứng dụng.",
  "Zalo cá nhân":
    "Đăng nhập bằng mã QR trên Zalo Web. Đến giờ hẹn, hoàn tất bài Nhật ký trên điện thoại.",
};
export function BrowserLauncher({ ctx, platform, id, children }) {
  const { run, busy, refresh, data, notify } = ctx;
  const {
    options = [],
    defaultBrowser,
    oldDefault,
    loginLinks,
  } = data.browsers || {};
  const saved = id ? data.logins[id]?.browser || oldDefault : null;
  const [choice, choose] = useState("");
  const browser =
    choice || (options.some((o) => o.id === saved) ? saved : defaultBrowser);
  const link = loginLinks?.[platform];
  const pending = data.browserPending;
  const disabled = busy || !!pending || !browser;
  const [copied, setCopied] = useState(false);
  const start = () => {
    if (disabled) return;
    run(async () => {
      await api("browser", { step: "start", platform, id, browser });
      await refresh();
      requestAnimationFrame(() =>
        document
          .querySelector(".browserFlow")
          ?.scrollIntoView({ block: "center" }),
      );
    });
  };
  const action = id
    ? "Đăng nhập lại"
    : personal.includes(platform)
      ? "Đăng nhập " + platform
      : platform === "Facebook"
        ? "Mở Meta Business Suite"
        : "Mở Zalo OA Manager";
  return (
    <div className="launcher">
      <div className="launchFields">
        <label>
          Trình duyệt
          <select
            value={browser || ""}
            disabled={busy || !!pending || !options.length}
            onChange={(e) => choose(e.target.value)}
          >
            {!options.length && <option value="">Chưa có trình duyệt</option>}
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        {link && (
          <div className="launchAddress">
            <span>Liên kết đăng nhập</span>
            <div className="row">
              <Link2 size={15} />
              <a
                href={link}
                title={link}
                target="_blank"
                rel="noreferrer"
                aria-disabled={disabled}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                  e.preventDefault();
                  start();
                }}
              >
                {link.replace(/^https:\/\//, "")}
              </a>
              <button
                type="button"
                className="icon"
                aria-label="Sao chép liên kết đăng nhập"
                title="Sao chép liên kết đăng nhập"
                onClick={() =>
                  run(async () => {
                    await navigator.clipboard.writeText(link);
                    setCopied(true);
                    notify("Đã sao chép liên kết đăng nhập");
                  })
                }
              >
                {copied ? <Check size={16} /> : <Copy size={16} />}
              </button>
            </div>
          </div>
        )}
      </div>
      {copied && (
        <p>
          Liên kết đã sao chép chỉ mở trang đăng nhập. Để lưu phiên, hãy mở từ
          Postly bằng trình duyệt đã chọn.
        </p>
      )}
      {!browser && (
        <p role="alert">Cài Chrome hoặc Edge rồi khởi động lại Postly.</p>
      )}
      {saved && browser && saved !== browser && (
        <p>
          Đổi trình duyệt sẽ mở hồ sơ mới. Postly chỉ thay hồ sơ cũ sau khi bạn
          xác nhận đúng kênh.
        </p>
      )}
      <div className="row wrap">
        {children}
        <button
          className={id ? "border" : "primary"}
          disabled={disabled}
          onClick={start}
        >
          {!id && pending
            ? "Đang kết nối " + caption(pending.platform)
            : action}
          <ArrowUpRight size={16} />
        </button>
      </div>
    </div>
  );
}
export function BrowserConnect({ ctx, platform, provider }) {
  return (
    <div className="stack browserConnect">
      <div className="row intro">
        <Brand name={platform} size={36} />
        <div>
          <h3>{caption(platform)}</h3>
          <p>
            {hints[platform] ||
              (platform === "Facebook"
                ? "Chọn Trang trong Meta Business Suite."
                : "Chọn tài khoản trong OA Manager.")}{" "}
            Bạn đăng nhập trực tiếp trong cửa sổ riêng.
          </p>
        </div>
      </div>
      <div className="stack browserCard">
        <div className="row spread wrap">
          <b className="row">
            <Monitor size={17} />
            Đăng nhập bằng trình duyệt
          </b>
          <span>Thử nghiệm</span>
        </div>
        <p>
          Mỗi kênh có một hồ sơ trên máy này. Không cần App ID, App Secret hay
          token.
        </p>
        <BrowserLauncher ctx={ctx} platform={platform} />
      </div>
      {provider && (
        <details className="oauthAlternative">
          <summary>Kết nối bằng ứng dụng OAuth riêng</summary>
          <SignIn ctx={ctx} platform={platform} provider={provider} />
        </details>
      )}
    </div>
  );
}

export function BrowserFlow({ ctx }) {
  const { run, busy, refresh, notify, data, manage, switchMode, open } = ctx;
  const { platform, flowId, closed, reconnect, browser, switching } =
    data.browserPending;
  const browserName = data.browsers?.options.find(
    (o) => o.id === browser,
  )?.label;
  const [identity, set] = useState(() =>
    data.browserPending.detected
      ? { name: data.browserPending.detected }
      : null,
  );
  const [error, report] = useState("");
  const detected = data.browserPending.detected;
  React.useEffect(() => {
    if (detected) set({ name: detected });
  }, [detected]);
  const fb = platform === "Facebook";
  const individual = personal.includes(platform);
  const step = (action) =>
    run(async () => {
      report("");
      try {
        const result = await api("browser", {
          step: action,
          flowId,
          name: identity?.name,
        });
        if (action === "inspect") return set(result);
        if (action === "resume") set(null);
        await refresh();
        if (action === "finish") {
          if (!manage) {
            open("");
            switchMode(false, 4);
          }
          notify(result.warning || "Đã kết nối " + caption(platform));
        }
      } catch (e) {
        if (action === "inspect") set(null);
        report(e.message);
        await refresh();
      }
    });
  return (
    <section className="stack browserCard browserFlow" aria-live="polite">
      <div className="row">
        <Brand name={platform} size={27} />
        <h3>
          {reconnect ? "Đăng nhập lại" : "Kết nối"} {caption(platform)} ·{" "}
          {browserName}
        </h3>
      </div>
      {closed ? (
        <>
          <p>
            Đã đóng cửa sổ đăng nhập. Bạn có thể tiếp tục với hồ sơ vừa dùng.
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => step("resume")}
          >
            Mở lại phiên
          </button>
        </>
      ) : identity ? (
        <>
          <label>
            {individual ? "Tài khoản" : fb ? "Tên Trang" : "Tên OA"} đang hiển
            thị
            <input
              value={identity.name}
              readOnly={reconnect || individual}
              maxLength={100}
              placeholder="Nhập đúng tên đang hiển thị"
              onChange={(e) => set({ ...identity, name: e.target.value })}
            />
          </label>
          {platform === "Facebook cá nhân" &&
            /^(@|ID )/.test(identity.name) && (
              <p>
                Facebook chưa hiển thị tên. Hãy đối chiếu tên người dùng hoặc ID
                trên đường dẫn trang cá nhân trước khi xác nhận.
              </p>
            )}
          {individual ? (
            platform === "Zalo cá nhân" && (
              <p>
                Postly nhận diện Zalo theo tên hiển thị. Bạn tự chọn tài khoản
                đăng Nhật ký trên điện thoại.
              </p>
            )
          ) : identity.asset ? (
            <p>
              Mã {fb ? "Trang" : "OA"} {identity.asset}
            </p>
          ) : (
            <p>
              OA được nhận diện theo tên. Nếu nhiều OA trùng tên, hãy dùng
              OAuth.
            </p>
          )}
          <p>
            Kiểm tra đúng tài khoản trước khi lưu.{" "}
            {switching
              ? "Xác nhận sẽ lưu phiên mới, xóa hồ sơ trình duyệt cũ của kênh và giữ lịch đăng."
              : "Postly sẽ đóng cửa sổ và giữ phiên trên máy này."}
          </p>
          <button
            className="primary"
            disabled={busy || !identity.name.trim()}
            onClick={() => step("finish")}
          >
            <Check size={16} />
            Xác nhận kết nối
          </button>
        </>
      ) : (
        <>
          <p>
            Đăng nhập trong cửa sổ vừa mở. {instructions[platform]} Giữ cửa sổ
            mở và quay lại đây trong 15 phút.
          </p>
          <button
            className="primary"
            disabled={busy}
            onClick={() => step("inspect")}
          >
            Tôi đã đăng nhập
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="row spread">
        <button
          className="border"
          disabled={busy}
          onClick={() => step("cancel")}
        >
          Hủy kết nối
        </button>
        {!closed && identity && (
          <button
            className="configButton"
            disabled={busy}
            onClick={() => step("inspect")}
          >
            <RotateCw size={15} />
            Nhận diện lại
          </button>
        )}
      </div>
    </section>
  );
}
