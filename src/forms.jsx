import React, { useState } from "react";
import {
  Sparkles,
  Upload,
  ImagePlus,
  Trash2,
  X,
  CalendarDays,
  ArrowRight,
  Link2,
  Send,
  Copy,
} from "lucide-react";
import { Brand } from "./icons";
import {
  platforms,
  direct,
  statuses,
  personal,
  assisted,
  supportsPersonalPost,
} from "../shared";
import { api } from "./api";
import { Selection, SignIn, Telegram } from "./login";
import { BrowserConnect, BrowserFlow } from "./browser";
import { Account, Campaign } from "./workflows";

const showWebhook = import.meta.env.VITE_SHOW_WEBHOOK === "1";
const connectionOptions = platforms.filter(
  (s) => showWebhook || s !== "Webhook",
);
function UploadFile({ demo, busy, run, refresh, done }) {
  return (
    <label className="border upload">
      <Upload size={16} />
      Tải ảnh lên
      <input
        hidden
        type="file"
        accept="image/png,image/jpeg,image/webp"
        disabled={busy}
        onChange={(e) => {
          const file = e.target.files[0];
          e.target.value = "";
          if (file)
            run(async () => {
              if (file.size > 8388608) throw Error("Tối đa 8 MB.");
              const data = await new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => resolve(r.result);
                r.onerror = reject;
                r.readAsDataURL(file);
              });
              const { image } = await api("upload", { demo, data });
              await refresh();
              done?.(image);
            });
        }}
      />
    </label>
  );
}
export function Library(ctx) {
  const { data, create, done } = ctx;
  return (
    <div className="stack">
      <div className="row spread">
        <p>{data.media.length} ảnh</p>
        <UploadFile {...ctx} />
      </div>
      <div className="gallery">
        {data.media.map((image) => (
          <button
            key={image}
            title={done ? "Chọn ảnh" : "Tạo bài từ ảnh"}
            onClick={() => (done ? done(image) : create("", { image }))}
          >
            <img src={image} alt="Ảnh trong thư viện" />
          </button>
        ))}
      </div>
      {!data.media.length && <p>Chọn tệp JPG, PNG hoặc WebP tối đa 8 MB.</p>}
    </div>
  );
}
function PersonalReview({ ctx, p, c }) {
  const { notify, run, busy, edit, refresh, data } = ctx;
  const input = { id: p.id, channel: c.id };
  const label =
    c.platform === "TikTok cá nhân"
      ? "Mở TikTok Studio"
      : c.platform === "Zalo cá nhân"
        ? "Mở Zalo Web"
        : "Mở trình soạn bài";
  return (
    <section className="stack manualCard">
      <b className="row">
        <Brand name={c.platform} />
        {c.name} · {c.platform}
      </b>
      <p>{p.results[c.id].message}</p>
      {c.platform === "Zalo cá nhân" && (
        <p>
          Trên điện thoại, mở Nhật ký → Hôm nay bạn thế nào? Chọn ảnh, nhập nội
          dung rồi bấm Đăng.
        </p>
      )}
      <div className="row wrap">
        <button
          className="border"
          disabled={busy}
          onClick={() =>
            run(async () => {
              await navigator.clipboard.writeText(p.text);
              notify("Đã sao chép nội dung");
            })
          }
        >
          Sao chép nội dung
        </button>
        {p.image && (
          <a className="border" href={p.image} download="postly.jpg">
            Tải ảnh
          </a>
        )}
      </div>
      <div className="row wrap">
        {data.logins[c.id] && (
          <button
            className="border"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const result = await api("open-personal", input);
                await refresh();
                notify(result.message);
              })
            }
          >
            {label}
          </button>
        )}
        {data.openEditors?.[c.id] === p.id && (
          <button
            className="border"
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (
                  !confirm(
                    "Đóng cửa sổ của bài viết này? Thay đổi chưa lưu trên mạng xã hội có thể bị mất.",
                  )
                )
                  return;
                await api("close-personal", input);
                await refresh();
              })
            }
          >
            Đóng cửa sổ
          </button>
        )}
        <button
          className="primary"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                !confirm(
                  "Bạn đã đăng bài này trên " +
                    c.platform +
                    " của " +
                    c.name +
                    "? Postly chỉ ghi nhận kết quả.",
                )
              )
                return;
              edit(await api("confirm-personal", input));
              await refresh();
              notify("Đã ghi nhận bài đăng");
            })
          }
        >
          Tôi đã đăng
        </button>
      </div>
    </section>
  );
}
export function Editor(ctx) {
  const {
    data,
    post: p,
    edit,
    open,
    create,
    run,
    refresh,
    demo,
    busy,
    notify,
  } = ctx;
  const [gallery, setGallery] = useState(false),
    [url, setUrl] = useState(p.image?.startsWith("https://"));
  const update = (patch) => edit({ ...p, ...patch });
  const readOnly = p.id && !["scheduled", "draft"].includes(p.status);
  const selected = data.channels.filter((c) => p.channels.includes(c.id));
  const canBePrivate =
    !demo &&
    selected.length === 1 &&
    selected[0].platform === "Facebook cá nhân" &&
    data.logins[selected[0].id]?.provider === "browser";
  const hasBrowser = selected.some(
    (c) => data.logins[c.id]?.provider === "browser",
  );
  const needsReview = (c) =>
    assisted.includes(c.platform) ||
    (supportsPersonalPost(c.platform) && !p.autoPersonal);
  const allReview = selected.length > 0 && selected.every(needsReview);
  const save = (action) =>
    run(async () => {
      if (!p.text.trim()) throw Error("Hãy nhập nội dung bài viết.");
      if (
        action !== "draft" &&
        !demo &&
        !confirm(
          (action === "now"
            ? "Xác nhận thực hiện ngay?"
            : "Xác nhận đặt lịch?") +
            (p.facebookOnlyMe ? "\nĐối tượng · Chỉ mình tôi\n" : "\n") +
            selected
              .map(
                (c) =>
                  (needsReview(c) ? "Chờ bạn đăng" : "Tự gửi") +
                  " · " +
                  c.name +
                  " (" +
                  c.platform +
                  ")",
              )
              .join("\n"),
        )
      )
        return;
      await api("posts", { demo, post: p, action });
      await refresh();
      open("");
      notify(
        action === "draft"
          ? "Đã lưu nháp"
          : action === "now"
            ? demo
              ? "Đã mô phỏng đăng bài"
              : "Đã đưa vào hàng đợi"
            : "Đã lên lịch",
      );
    });
  return (
    <div className="stack">
      {demo && (
        <div className="notice">
          Không gian mẫu · Bài viết không được gửi ra ngoài.
        </div>
      )}
      {readOnly ? (
        <>
          <div className="row">
            <i className={p.status} />
            {statuses[p.status]} · {p.time.replace("T", " ")}
          </div>
          <div className="bodycopy">{p.text}</div>
          {p.facebookOnlyMe && <b>Đối tượng đã chọn · Chỉ mình tôi</b>}
          {p.image && (
            <img
              className="preview"
              src={p.image}
              referrerPolicy="no-referrer"
            />
          )}
          {(p.targets || selected).map((c) =>
            p.status === "manual" && p.results?.[c.id]?.status === "manual" ? (
              <PersonalReview key={c.id} ctx={ctx} p={p} c={c} />
            ) : (
              <div className="row wrap" key={c.id}>
                <Brand name={c.platform} />
                <span>
                  {c.name} · {c.platform}
                </span>
                {p.results?.[c.id]?.message && (
                  <span>{p.results[c.id].message}</span>
                )}
              </div>
            ),
          )}
          {p.error && <p>{p.error}</p>}
          <button
            className="border"
            onClick={() =>
              create("", {
                text: p.text,
                image: p.image,
                imagePrompt: p.imagePrompt,
                facebookOnlyMe: p.facebookOnlyMe,
                channels: selected.map((c) => c.id),
              })
            }
          >
            <Copy />
            Nhân bản bài viết
          </button>
        </>
      ) : (
        <>
          <div>
            <h3>Kênh đăng</h3>
            <div className="row wrap">
              {data.channels.map((c) => (
                <button
                  key={c.id}
                  disabled={!!p.facebookOnlyMe}
                  className={
                    "border chip " +
                    (p.channels.includes(c.id) ? "selected" : "")
                  }
                  onClick={() =>
                    update({
                      channels: p.channels.includes(c.id)
                        ? p.channels.filter((id) => id !== c.id)
                        : [...p.channels, c.id],
                    })
                  }
                >
                  <Brand size={17} name={c.platform} />
                  {demo
                    ? c.platform
                    : c.name +
                      (personal.includes(c.platform) ? " · Cá nhân" : "")}
                </button>
              ))}
              {!data.channels.length && (
                <p>Lưu nháp trước, sau đó thêm kênh để đăng bài.</p>
              )}
            </div>
            {(canBePrivate || p.facebookOnlyMe) && (
              <label className="row">
                <input
                  type="checkbox"
                  checked={!!p.facebookOnlyMe}
                  onChange={(e) => update({ facebookOnlyMe: e.target.checked })}
                />
                Chỉ mình tôi · Facebook cá nhân
              </label>
            )}
            {!demo &&
              selected
                .filter((c) => direct.includes(c.platform) || data.logins[c.id])
                .map((c) => {
                  const result = data.checks[c.id];
                  return (
                    <div key={c.id} className="inlineCheck row spread wrap">
                      <span>
                        <i
                          className={
                            result
                              ? result.ok
                                ? "published"
                                : "failed"
                              : "draft"
                          }
                        />{" "}
                        {c.name} ·{" "}
                        {result?.ok
                          ? result.name
                          : result
                            ? "Cần kiểm tra lại"
                            : "Chưa xác minh"}
                      </span>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const info = await api("check", { id: c.id });
                            await refresh();
                            notify(info.note);
                          })
                        }
                      >
                        Kiểm tra
                      </button>
                    </div>
                  );
                })}
          </div>
          {selected.some((c) => personal.includes(c.platform)) && (
            <div className="stack personalMode">
              {selected.some((c) => supportsPersonalPost(c.platform)) && (
                <>
                  <label className="row">
                    <input
                      type="checkbox"
                      checked={!!p.autoPersonal}
                      onChange={(e) =>
                        update({ autoPersonal: e.target.checked })
                      }
                    />
                    Tự đăng bài này lên Facebook và Instagram cá nhân đã chọn
                  </label>
                  <p>
                    {p.facebookOnlyMe
                      ? "Postly sẽ dừng nếu không xác minh được Chỉ mình tôi. Bỏ chọn để đổi kênh."
                      : p.autoPersonal
                        ? "Postly dùng đối tượng xem mặc định của tài khoản. Kiểm tra quyền riêng tư trước khi gửi."
                        : "Đến giờ hẹn, mở bài trong Postly để điền bản nháp và duyệt trên mạng xã hội."}
                  </p>
                </>
              )}
              {selected.some((c) => assisted.includes(c.platform)) && (
                <p>
                  Zalo cá nhân và TikTok cá nhân cần bạn hoàn tất. Postly sẽ
                  nhắc trên web khi đến giờ.
                </p>
              )}
            </div>
          )}
          {hasBrowser && (
            <div className="notice">
              Giữ máy và Postly hoạt động đến giờ đăng. Dùng ảnh tải lên hoặc
              chọn trong thư viện.
              {selected.some(
                (c) =>
                  c.platform === "Zalo OA" &&
                  data.logins[c.id]?.provider === "browser",
              ) &&
                " Zalo OA cần ảnh bìa. Dòng đầu là tiêu đề, tối đa 150 ký tự."}
            </div>
          )}
          {selected.some((c) => data.logins[c.id]?.provider === "tiktok") && (
            <div className="notice">
              TikTok nhận ảnh từ URL HTTPS đã xác minh. Mở thông báo trong hộp
              thư TikTok để hoàn tất đăng bài.
            </div>
          )}
          {selected.some((c) =>
            ["linkedin", "google"].includes(data.logins[c.id]?.provider),
          ) && (
            <div className="notice">
              Bài LinkedIn và YouTube sẽ được đăng công khai.
            </div>
          )}
          <label>
            Nội dung bài viết
            <textarea
              rows="5"
              value={p.text}
              maxLength={10000}
              placeholder="Bạn muốn chia sẻ điều gì?"
              onChange={(e) => update({ text: e.target.value })}
            />
          </label>
          {p.imagePrompt && (
            <label>
              Prompt hình ảnh
              <textarea
                rows="2"
                value={p.imagePrompt}
                onChange={(e) => update({ imagePrompt: e.target.value })}
              />
            </label>
          )}
          {p.image && (
            <div className="photo">
              <img
                className="preview"
                src={p.image}
                referrerPolicy="no-referrer"
              />
              <button className="icon" onClick={() => update({ image: "" })}>
                <X />
              </button>
            </div>
          )}
          <div className="row wrap">
            <UploadFile
              {...ctx}
              done={(image) => {
                update({ image });
                setUrl(false);
              }}
            />
            <button className="border" onClick={() => setGallery(!gallery)}>
              <ImagePlus size={16} />
              Thư viện
            </button>
            {!hasBrowser && (
              <button className="border" onClick={() => setUrl(!url)}>
                <Link2 size={16} />
                URL ảnh
              </button>
            )}
          </div>
          {gallery && (
            <div className="gallery">
              {data.media.map((image) => (
                <button
                  key={image}
                  onClick={() => {
                    update({ image });
                    setGallery(false);
                    setUrl(false);
                  }}
                >
                  <img src={image} />
                </button>
              ))}
              {!data.media.length && <p>Chưa có ảnh.</p>}
            </div>
          )}
          {hasBrowser && p.image?.startsWith("https://") && (
            <p role="alert">
              Thay URL bằng ảnh trong thư viện để đăng qua trình duyệt.
            </p>
          )}
          {!hasBrowser &&
            (url ||
              (!demo &&
                selected.some(
                  (c) =>
                    ["Zalo OA", "Instagram"].includes(c.platform) &&
                    data.logins[c.id]?.provider !== "browser",
                ))) && (
              <label>
                URL ảnh HTTPS công khai (Instagram dùng JPEG, Zalo OA tối đa 1
                MB)
                <input
                  type="url"
                  value={p.image?.startsWith("/") ? "" : p.image}
                  onChange={(e) => update({ image: e.target.value })}
                />
              </label>
            )}
          <label>
            Thời gian đăng (GMT+7)
            <input
              type="datetime-local"
              value={p.time}
              onChange={(e) => update({ time: e.target.value })}
            />
          </label>
          <div className="row wrap end">
            <button
              className="border"
              disabled={busy}
              onClick={() => save("draft")}
            >
              {p.status === "scheduled" ? "Hủy lịch, lưu nháp" : "Lưu nháp"}
            </button>
            <button
              className="border"
              disabled={busy || !selected.length}
              onClick={() => save("now")}
            >
              <Send size={16} />
              {allReview ? "Chuẩn bị ngay" : "Đăng ngay"}
            </button>
            <button
              className="primary"
              disabled={busy || !selected.length}
              onClick={() => save("scheduled")}
            >
              <CalendarDays size={17} />
              Lên lịch
            </button>
          </div>
        </>
      )}
      {p.id && p.status !== "sending" && (
        <button
          className="danger"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                confirm(
                  "Xóa bài khỏi Postly? Bài đã đăng trên mạng xã hội được giữ nguyên.",
                )
              ) {
                await api("delete", { demo, id: p.id });
                await refresh();
                open("");
                notify("Đã xóa bài");
              }
            })
          }
        >
          <Trash2 size={16} />
          Xóa khỏi Postly
        </button>
      )}
    </div>
  );
}
export function Connections({
  demo,
  switchMode,
  manage,
  data,
  run,
  busy,
  refresh,
  notify,
  open,
}) {
  const [platform, pick] = useState(personal[0]);
  const individual = personal.includes(platform);
  const provider =
    platform === "Instagram"
      ? "instagram"
      : Object.keys(data.providers).find((k) =>
          data.providers[k].platforms.includes(platform),
        );
  const ctx = {
    demo,
    switchMode,
    manage,
    data,
    run,
    busy,
    refresh,
    notify,
    open,
  };
  if (demo)
    return (
      <div className="stack">
        <p>
          Chuyển sang không gian cá nhân để thêm tài khoản thật. Bài mẫu vẫn
          được giữ riêng.
        </p>
        <button className="primary" onClick={() => switchMode(false, 4)}>
          Kết nối kênh thật
          <ArrowRight />
        </button>
      </div>
    );
  return (
    <div className="stack">
      {manage && <Selection {...ctx} />}
      {data.browserPending && (
        <BrowserFlow key={data.browserPending.flowId} ctx={ctx} />
      )}
      {manage &&
        data.channels.map((c) => (
          <Account key={c.id} {...{ c, data, run, busy, notify, refresh }} />
        ))}
      {manage && <h2>Thêm kênh</h2>}
      <div className="accountType" role="group" aria-label="Loại tài khoản">
        <button
          aria-pressed={individual}
          onClick={() => {
            if (!individual) pick(personal[0]);
          }}
        >
          Cá nhân
        </button>
        <button
          aria-pressed={!individual}
          onClick={() => {
            if (individual) pick("Facebook");
          }}
        >
          Trang và kênh khác
        </button>
      </div>
      <div className="netGrid">
        {(individual ? personal : connectionOptions).map((s) => (
          <button
            aria-label={s === "Facebook" ? "Facebook Page" : s}
            className={"border chip " + (platform === s ? "selected" : "")}
            aria-pressed={platform === s}
            key={s}
            onClick={() => pick(s)}
          >
            <Brand name={s} size={21} />
            {s === "Facebook" ? "Facebook Page" : s.replace(" cá nhân", "")}
          </button>
        ))}
      </div>
      {individual || ["Facebook", "Zalo OA"].includes(platform) ? (
        <BrowserConnect
          key={platform}
          ctx={ctx}
          platform={platform}
          provider={provider}
        />
      ) : (
        provider && (
          <SignIn
            key={platform}
            ctx={ctx}
            platform={platform}
            provider={provider}
          />
        )
      )}
      {platform === "Instagram" && (
        <SignIn ctx={ctx} platform={platform} provider="meta" alternate />
      )}
      {platform === "Telegram" && <Telegram ctx={ctx} />}
      {showWebhook && !individual && !direct.includes(platform) && (
        <details className="hook" key={platform} open={platform === "Webhook"}>
          <summary>Kết nối qua webhook</summary>
          <form
            key={platform}
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              run(async () => {
                await api("connect", {
                  platform,
                  target: "",
                  ...Object.fromEntries(new FormData(form)),
                });
                form.reset();
                await refresh();
                open("");
                if (!manage) switchMode(false, 4);
                notify("Đã lưu webhook");
              });
            }}
          >
            <p>Nhập địa chỉ HTTPS của máy chủ nhận bài do bạn quản lý.</p>
            <label>
              Tên hiển thị
              <input
                name="name"
                required
                maxLength="50"
                placeholder="Tên trang hoặc tài khoản"
              />
            </label>
            <label>
              Webhook HTTPS
              <input required name="target" type="url" />
            </label>
            <label>
              Bearer token (nếu có)
              <input name="token" type="password" autoComplete="new-password" />
            </label>
            <button className="primary" disabled={busy}>
              Lưu kết nối
            </button>
          </form>
        </details>
      )}
    </div>
  );
}
export function Studio(ctx) {
  const { create, open, run, data, busy, demo, refresh, switchMode } = ctx;
  const [batch, changeMode] = useState(
    () => !demo && (!data.ai || sessionStorage.campaign === "1"),
  );
  React.useEffect(() => {
    if (!demo) sessionStorage.removeItem("campaign");
  }, [demo]);
  const [brief, write] = useState(""),
    [tone, setTone] = useState("Thân thiện"),
    [image, setImage] = useState(false);
  const prompt =
    "Viết một bài marketing tiếng Việt, giọng " +
    tone.toLowerCase() +
    ", kèm lời kêu gọi hành động và một prompt hình ảnh chi tiết cho chủ đề sau. " +
    brief;
  const tabs = (
    <div className="studioTabs">
      <button
        className={!batch ? "selected" : ""}
        onClick={() => changeMode(false)}
      >
        Một bài viết
      </button>
      <button
        className={batch ? "selected" : ""}
        onClick={() => changeMode(true)}
      >
        Chiến dịch MCP
      </button>
    </div>
  );
  if (batch)
    return (
      <div className="stack">
        {tabs}
        {demo ? (
          <>
            <p>
              Chiến dịch MCP lưu các bản nháp trong không gian cá nhân. Bạn có
              thể bắt đầu ngay cả khi chưa thêm kênh.
            </p>
            <button
              className="primary"
              onClick={() => {
                sessionStorage.campaign = "1";
                switchMode(false, 3);
              }}
            >
              Tạo chiến dịch cá nhân
              <ArrowRight />
            </button>
          </>
        ) : (
          <Campaign {...ctx} />
        )}
      </div>
    );
  return (
    <div className="stack">
      {tabs}
      <p>Mô tả sản phẩm, khách hàng và mục tiêu của bài viết.</p>
      <label>
        Ý tưởng
        <textarea
          rows={4}
          placeholder="Giới thiệu sản phẩm mới tới khách hàng trẻ…"
          value={brief}
          onChange={(e) => write(e.target.value)}
        />
      </label>
      <label>
        Giọng văn
        <select value={tone} onChange={(e) => setTone(e.target.value)}>
          {["Thân thiện", "Chuyên nghiệp", "Hài hước", "Truyền cảm hứng"].map(
            (t) => (
              <option key={t}>{t}</option>
            ),
          )}
        </select>
      </label>
      {data.ai ? (
        <>
          <label className="row">
            <input
              type="checkbox"
              checked={image}
              onChange={(e) => setImage(e.target.checked)}
            />
            Tạo cả ảnh qua API (có tính phí)
          </label>
          <button
            className="primary"
            disabled={!brief.trim() || busy}
            onClick={() =>
              run(async () => {
                const result = await api("generate", { prompt, image, demo });
                await refresh();
                create("", result);
              })
            }
          >
            <Sparkles />
            {busy ? "Đang tạo…" : "Tạo nội dung"}
          </button>
        </>
      ) : (
        <>
          <div className="notice">
            Chưa cấu hình OpenAI API. Bạn có thể sao chép yêu cầu dưới đây sang
            AI đã kết nối MCP.
          </div>
          <pre>{prompt} Sau đó lưu bản nháp vào Postly bằng create_draft.</pre>
          <button
            className="primary"
            disabled={!brief.trim()}
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(
                  prompt + " Sau đó lưu bản nháp vào Postly bằng create_draft.",
                );
                open("mcp");
              })
            }
          >
            <Copy />
            Sao chép và xem cấu hình MCP
          </button>
        </>
      )}
      <button className="border" onClick={() => open("mcp")}>
        Hướng dẫn kết nối AI
      </button>
    </div>
  );
}
