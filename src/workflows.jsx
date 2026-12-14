import React, { useState } from "react";
import {
  Cable,
  Copy,
  CheckCircle2,
  ChevronRight,
  Clock3,
  KeyRound,
  RefreshCw,
  Trash2,
  CalendarDays,
} from "lucide-react";
import { api } from "./api";
import { begin } from "./login";
import { BrowserLauncher } from "./browser";
import { Brand } from "./icons";
import { addDays, direct, today, statuses } from "../shared";

const when = (t) =>
  t.slice(8, 10) +
  "/" +
  t.slice(5, 7) +
  "/" +
  t.slice(0, 4) +
  " · " +
  t.slice(11);
export function Account({ c, data, run, busy, notify, refresh }) {
  const [editing, setEdit] = useState(false);
  const result = data.checks[c.id];
  const auth = data.logins[c.id];
  const provider =
    auth?.provider ||
    { Facebook: "meta", Instagram: "meta", "Zalo OA": "zalo" }[c.platform];
  const verify = (token) =>
    run(async () => {
      const result = await api("check", { id: c.id, token });
      await refresh();
      setEdit(false);
      notify(
        token
          ? "Đã xác minh và thay token"
          : result.ok
            ? "Đã xác minh tài khoản"
            : result.note,
      );
    });
  return (
    <section className="account">
      <div className="row spread wrap">
        <div className="row">
          <Brand size={26} name={c.platform} />
          <div>
            <b>{c.name}</b>
            <small>
              {c.platform}
              {provider === "browser" &&
                " · " +
                  (data.browsers?.options.find(
                    (o) => o.id === (auth.browser || data.browsers.oldDefault),
                  )?.label || "Trình duyệt đã lưu")}
            </small>
          </div>
        </div>
        <button
          className="danger"
          disabled={busy}
          onClick={() =>
            run(async () => {
              if (
                confirm(
                  "Gỡ kết nối " +
                    c.name +
                    "?" +
                    (provider === "browser"
                      ? " Hồ sơ trình duyệt riêng trên máy sẽ bị xóa."
                      : ""),
                )
              ) {
                await api("disconnect", { id: c.id });
                await refresh();
              }
            })
          }
        >
          Gỡ kênh
        </button>
      </div>
      {!direct.includes(c.platform) && !auth ? (
        <p>Kết nối qua webhook. Phản hồi sẽ hiển thị sau khi gửi bài.</p>
      ) : (
        <>
          <div className="health">
            <div className="row">
              <i
                className={
                  result ? (result.ok ? "published" : "failed") : "draft"
                }
              />
              {result?.ok
                ? "Đã xác minh · " + result.name
                : result
                  ? "Cần kiểm tra lại"
                  : "Chưa xác minh"}
            </div>
            {result && (
              <>
                <p>{result.note}</p>
                <small>{when(result.at)} GMT+7</small>
              </>
            )}
            {auth?.expiresAt && (
              <small>
                {auth.expiresAt < Date.now() ? "Đã hết hạn" : "Hạn hiện tại"} ·{" "}
                {new Date(auth.expiresAt).toLocaleDateString("vi-VN")}
                {auth.renewable ? " · Tự gia hạn khi sử dụng" : ""}
              </small>
            )}
          </div>
          {provider === "browser" ? (
            <BrowserLauncher
              key={auth.browser || "original"}
              platform={c.platform}
              id={c.id}
              ctx={{ data, run, busy, notify, refresh }}
            >
              <button
                className="border"
                disabled={busy}
                onClick={() => verify()}
              >
                <RefreshCw size={15} />
                Kiểm tra
              </button>
            </BrowserLauncher>
          ) : (
            <div className="row wrap">
              <button
                className="border"
                disabled={busy}
                onClick={() => verify()}
              >
                <RefreshCw size={15} />
                Kiểm tra
              </button>
              {provider ? (
                <button
                  className="border"
                  disabled={busy}
                  onClick={() => run(() => begin(provider, c.platform, c.id))}
                >
                  <KeyRound size={15} />
                  Đăng nhập lại
                </button>
              ) : (
                <button
                  className="border"
                  disabled={busy}
                  onClick={() => setEdit(!editing)}
                >
                  <KeyRound size={15} />
                  {editing ? "Đóng" : "Đổi token"}
                </button>
              )}
            </div>
          )}
          {editing && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                verify(e.currentTarget.elements.token.value);
              }}
            >
              <label>
                Token mới
                <input
                  name="token"
                  required
                  type="password"
                  autoComplete="new-password"
                />
              </label>
              <button className="primary" disabled={busy}>
                Kiểm tra và thay token
              </button>
            </form>
          )}
        </>
      )}
    </section>
  );
}

export function Campaign({ data, run, busy, notify, refresh, create, open }) {
  const [text, write] = useState(""),
    [tone, setTone] = useState("Thân thiện"),
    [count, amount] = useState(3),
    [interval, space] = useState(1),
    [first, start] = useState(addDays(today(), 1) + "T09:00"),
    [targets, pick] = useState([]);
  const last = first
    ? addDays(first.slice(0, 10), (count - 1) * interval) + first.slice(10)
    : "";
  const [showForm, show] = useState(!data.briefs.length);
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      await api("brief", {
        brief: text,
        tone,
        first,
        count,
        interval,
        targets,
      });
      await refresh();
      write("");
      pick([]);
      show(false);
      notify("Đã lưu yêu cầu cho AI qua MCP");
    });
  };
  return (
    <div className="stack">
      <div className="row spread wrap">
        <h2>Chiến dịch qua MCP</h2>
        <button className="border" onClick={() => show(!showForm)}>
          {showForm ? "Thu gọn" : "+ Tạo yêu cầu"}
        </button>
      </div>
      {showForm && (
        <form className="stack" onSubmit={submit}>
          <p>
            Lên kế hoạch cho tối đa 14 bài. AI soạn nội dung và prompt ảnh riêng
            cho từng ngày. Bạn duyệt từng bài trước khi đăng.
          </p>
          <label>
            Mục tiêu chiến dịch
            <textarea
              placeholder="Sản phẩm, khách hàng, ưu đãi và điều cần nhấn mạnh…"
              value={text}
              rows={4}
              required
              maxLength={3500}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <div className="planGrid">
            <label>
              Giọng văn
              <select value={tone} onChange={(e) => setTone(e.target.value)}>
                {[
                  "Thân thiện",
                  "Chuyên nghiệp",
                  "Hài hước",
                  "Truyền cảm hứng",
                ].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              Bài đầu tiên (GMT+7)
              <input
                type="datetime-local"
                min={today() + "T00:00"}
                max="9998-12-31T23:59"
                required
                value={first}
                onChange={(e) => start(e.target.value)}
              />
            </label>
            <label>
              Số bài
              <select value={count} onChange={(e) => amount(+e.target.value)}>
                {Array.from({ length: 14 }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1} bài
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tần suất
              <select
                disabled={count === 1}
                value={interval}
                onChange={(e) => space(+e.target.value)}
              >
                {[1, 2, 3, 5, 7, 14, 30].map((n) => (
                  <option key={n} value={n}>
                    {n === 1 ? "Mỗi ngày" : "Mỗi " + n + " ngày"}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {data.channels.length > 0 && (
            <div>
              <h3>Kênh đề xuất</h3>
              <div className="row wrap">
                {data.channels.map((c) => (
                  <button
                    type="button"
                    key={c.id}
                    className={
                      "border chip " +
                      (targets.includes(c.id) ? "selected" : "")
                    }
                    onClick={() =>
                      pick(
                        targets.includes(c.id)
                          ? targets.filter((id) => id !== c.id)
                          : [...targets, c.id],
                      )
                    }
                  >
                    <Brand name={c.platform} size={17} />
                    {c.name}
                  </button>
                ))}
              </div>
            </div>
          )}
          {last && (
            <div className="row notice">
              <CalendarDays size={18} />
              {count} bản nháp · {count > 1 ? "Bài cuối vào " : ""}
              {when(last)}
            </div>
          )}
          <button className="primary" disabled={busy || !text.trim()}>
            <Cable />
            Lưu yêu cầu cho AI
          </button>
        </form>
      )}
      <button className="border" onClick={() => open("mcp")}>
        Cấu hình MCP
      </button>
      {data.briefs.map((b) => {
        const waiting = b.status === "pending";
        const instruction =
          "Dùng MCP Postly gọi list_briefs, chỉ xử lý yêu cầu " +
          b.id +
          ". Viết một bài tiếng Việt cho mỗi mốc thời gian, đúng giọng văn, không bịa ưu đãi. Gọi complete_brief với id này và items theo thứ tự thời gian, mỗi mục gồm text và imagePrompt. Chỉ lưu bản nháp.";
        return (
          <section className="request stack" key={b.id}>
            <div className="row spread">
              <div className={"row " + (waiting ? "pending" : "ready")}>
                {waiting ? <Clock3 size={17} /> : <CheckCircle2 size={17} />}
                {waiting ? "Chờ AI xử lý" : "Đã tạo bản nháp"}
              </div>
              <button
                className="icon"
                title="Xóa yêu cầu"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (
                      !confirm(
                        "Xóa yêu cầu này? Các bài đã tạo vẫn được giữ lại.",
                      )
                    )
                      return;
                    await api("remove-brief", { id: b.id });
                    await refresh();
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
            <div>
              <b>{b.brief}</b>
              <small>
                {b.times.length} bài · {b.tone} · Từ {when(b.times[0])}
              </small>
            </div>
            {waiting ? (
              <>
                <p>
                  Dán lệnh sau vào ứng dụng AI đã kết nối Postly để bắt đầu.
                </p>
                <details>
                  <summary>Xem lệnh</summary>
                  <pre>{instruction}</pre>
                </details>
                <button
                  className="border"
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(instruction);
                      notify("Đã sao chép lệnh cho AI");
                    })
                  }
                >
                  <Copy size={16} />
                  Sao chép lệnh cho AI
                </button>
              </>
            ) : (
              <div>
                {b.posts.map((id) => {
                  const p = data.posts.find((p) => p.id === id);
                  return p ? (
                    <button
                      key={id}
                      className="review"
                      onClick={() => create("", p)}
                    >
                      <i className={p.status} />
                      <span className="grow">
                        {p.text}
                        <small>
                          {statuses[p.status]} · {when(p.time)}
                        </small>
                      </span>
                      <ChevronRight size={16} />
                    </button>
                  ) : (
                    <small key={id}>Bài đã bị xóa</small>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
