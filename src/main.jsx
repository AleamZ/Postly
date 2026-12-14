import React, { useState as state, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/inter/index.css";

import "./style.css";
import {
  CalendarDays,
  Files,
  Images,
  Sparkles,
  Plus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronsUpDown,
  Settings,
  Plug,
  Menu,
  X,
  List,
  SlidersHorizontal,
  Ellipsis,
  Search,
  Check,
  CirclePlus,
  ArrowRight,
  Globe,
  Pencil,
  Coffee,
  Layers3,
} from "lucide-react";
import { stamp, today, monday, addDays, statuses } from "../shared";
import { Brand } from "./icons";
import { Editor, Connections, Studio, Library } from "./forms";
import { api } from "./api";
import { onReturn } from "./login";
import { McpSetup } from "./mcp-setup";
const nav = [
  ["Lịch đăng bài", CalendarDays],
  ["Bài viết", Files],
  ["Thư viện ảnh", Images],
  ["AI Studio", Sparkles],
];
const days = [
  "Thứ Hai",
  "Thứ Ba",
  "Thứ Tư",
  "Thứ Năm",
  "Thứ Sáu",
  "Thứ Bảy",
  "Chủ nhật",
];
const pretty = (d) => d.slice(0, 10).split("-").reverse().join("/");
function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onMouseDown={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogBody">
        <div className="row spread">
          <h2>{title}</h2>
          <button className="icon" onClick={close} aria-label="Đóng">
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function App() {
  const connections =
    Boolean(onReturn) ||
    location.hash === "#channels" ||
    location.search === "?channels=1";
  const [demo, mode] = state(!connections && localStorage.space !== "live");
  useEffect(() => {
    if (connections) localStorage.space = "live";
  }, []);
  const [data, set] = state(),
    [page, go] = state(connections ? 4 : 0),
    [panel, open] = state(location.search === "?mcp=1" ? "mcp" : ""),
    [post, edit] = state({}),
    [menu, expand] = state(false);
  const [filter, select] = state(""),
    [status, choose] = state(""),
    [search, query] = state(""),
    [date, pick] = state(today()),
    [view, show] = state("Tuần"),
    [list, toggle] = state(false);
  const [message, tell] = state(""),
    [busy, lock] = state(false),
    [name, rename] = state(localStorage.workspace || "Của tôi");
  const timer = useRef(),
    active = useRef(demo);
  useEffect(() => {
    if (panel !== "mcp" && location.search === "?mcp=1")
      history.replaceState(null, "", "/");
  }, [panel]);
  const notify = (m) => {
    clearTimeout(timer.current);
    tell(m);
    timer.current = setTimeout(() => tell(""), 4300);
  };
  async function refresh(d = demo) {
    const result = await api("state?demo=" + Number(d));
    if (active.current === d) set(result);
  }
  useEffect(() => {
    refresh().catch(() => notify("Không kết nối được máy chủ"));
    const i = setInterval(() => refresh().catch(() => {}), 5000);
    return () => clearInterval(i);
  }, [demo]);
  const run = async (fn) => {
    if (busy) return;
    lock(true);
    try {
      await fn();
    } catch (e) {
      notify(e.message);
    } finally {
      lock(false);
    }
  };
  const navigate = (n) => {
    if (n !== 4 && connections) history.replaceState(null, "", "/");
    go(n);
    expand(false);
    open("");
    select("");
    choose("");
    query("");
  };
  const switchMode = (d, target = 0) => {
    active.current = d;
    mode(d);
    localStorage.space = d ? "demo" : "live";
    navigate(target);
    pick(today());
    if (d !== demo) set(null);
  };
  if (!data)
    return <div className="empty">{message || "Đang tải Postly…"}</div>;
  const { posts, channels, media } = data;
  const waiting = posts.filter((p) => p.status === "manual");
  const create = (day = "", p = {}) => {
    edit({
      time:
        day && day > today()
          ? day + "T09:00"
          : day && day < today()
            ? day + "T09:00"
            : stamp(Date.now() + 3600000),
      text: "",
      image: "",
      channels: filter ? [filter] : [],
      ...p,
    });
    open("editor");
  };
  const start =
    view === "Tháng" ? monday(date.slice(0, 7) + "-01") : monday(date);
  const dates = Array.from({ length: view === "Tháng" ? 42 : 7 }, (_, i) =>
    addDays(start, i),
  );
  const shift = (n) =>
    pick(
      view === "Tuần"
        ? addDays(date, n * 7)
        : new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1 + n, 1))
            .toISOString()
            .slice(0, 10),
    );
  const visible = posts.filter(
    (p) =>
      (!filter || p.channels.includes(filter)) &&
      (!status || p.status === status) &&
      p.text.toLowerCase().includes(search.toLowerCase()) &&
      (page === 1 ||
        (view === "Tháng"
          ? date.slice(0, 7) === p.time.slice(0, 7)
          : dates.includes(p.time.slice(0, 10)))),
  );
  const ctx = {
    demo,
    data,
    post,
    edit,
    run,
    refresh,
    busy,
    create,
    notify,
    open,
    switchMode,
  };
  const heading = nav[page]?.[0] || "Kênh kết nối";
  const add = () => {
    expand(false);
    open("connect");
  };
  const titles = {
    editor: post.id ? "Chi tiết bài viết" : "Tạo bài viết",
    settings: "Cài đặt",
    workspace: "Không gian làm việc",
    connect: "Kết nối kênh",
    mcp: "Tích hợp MCP",
    ai: "Tạo với AI",
  };
  function card(p, small = false) {
    const targets =
      p.targets || channels.filter((c) => p.channels.includes(c.id));
    return (
      <button
        key={p.id}
        className={"card " + (small ? "mini" : "")}
        onClick={() => create("", p)}
      >
        <div className="row spread cardhead">
          <span className="row logos">
            {targets.length ? (
              targets
                .slice(0, 3)
                .map((c) => <Brand key={c.id} name={c.platform} size={18} />)
            ) : (
              <Pencil size={15} />
            )}
          </span>
          <Ellipsis size={17} />
        </div>
        {p.image && <img src={p.image} alt="" referrerPolicy="no-referrer" />}
        <span className="caption">{p.text}</span>
        <span className="row time" title={statuses[p.status]}>
          <i className={p.status} />
          {p.time.slice(11)}
          {(page === 1 || list) && " · " + pretty(p.time)}
          {(list || page === 1) && <span>{statuses[p.status]}</span>}
        </span>
      </button>
    );
  }
  const channelFilter = (
    <div className="inputButton">
      <SlidersHorizontal size={16} />
      <select
        value={filter}
        aria-label="Lọc theo kênh"
        onChange={(e) => select(e.target.value)}
      >
        <option value="">Tất cả kênh</option>
        {channels.map((c) => (
          <option key={c.id} value={c.id}>
            {c.platform}
            {!demo ? " · " + c.name : ""}
          </option>
        ))}
      </select>
      <ChevronDown size={15} />
    </div>
  );
  return (
    <div className="app">
      {menu && <div className="shade" onClick={() => expand(false)} />}
      <aside className={menu ? "shown" : ""}>
        <div className="logo row">
          <img src="/mark.svg" />
          Postly
        </div>
        <button className="workspace" onClick={() => open("workspace")}>
          <span className="avatar">
            {demo ? <Coffee size={20} /> : name[0]}
          </span>
          <span className="grow">
            {demo ? "Mộc Coffee" : name}
            <small>{demo ? "Không gian mẫu" : "Cá nhân"}</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
        <nav>
          {nav.map(([label, Icon], i) => (
            <button
              key={label}
              className={page === i ? "active" : ""}
              onClick={() => navigate(i)}
            >
              <Icon />
              {label}
              {i === 1 && <small className="count">{posts.length}</small>}
            </button>
          ))}
        </nav>
        <div className="row spread channelsTitle">
          <button onClick={() => navigate(4)}>Kênh kết nối</button>
          <button className="icon" aria-label="Kết nối kênh" onClick={add}>
            <Plus size={17} />
          </button>
        </div>
        <nav className="networks">
          {channels.map((c) => (
            <button
              key={c.id}
              className={filter === c.id ? "active" : ""}
              onClick={() => {
                navigate(0);
                select(c.id === filter ? "" : c.id);
              }}
            >
              <Brand name={c.platform} />
              <span>{demo ? c.platform : c.name}</span>
              {filter === c.id && <Check size={15} />}
            </button>
          ))}
          <button className="muted" onClick={add}>
            <CirclePlus />
            Thêm kênh
          </button>
        </nav>
        <nav className="bottom">
          <button onClick={() => open("mcp")}>
            <Plug />
            Tích hợp MCP
          </button>
          <button onClick={() => open("settings")}>
            <Settings />
            Cài đặt
          </button>
        </nav>
        <button className="profile" onClick={() => open("workspace")}>
          <span className="user">
            {demo ? <img src="/sample/7.jpg" /> : name[0]}
          </span>
          <span className="grow">
            {demo ? "Minh Anh" : name}
            <small>{demo ? "Quản trị viên" : "Cá nhân"}</small>
          </span>
          <ChevronsUpDown size={16} />
        </button>
      </aside>
      <main>
        <header className="row spread">
          <div className="row">
            <button
              className="mobile icon"
              aria-label="Menu"
              onClick={() => expand(true)}
            >
              <Menu />
            </button>
            <h1>{heading}</h1>
          </div>
          <div className="row actions">
            {page !== 3 && (
              <button className="ai" onClick={() => open("ai")}>
                <Sparkles size={18} />
                Tạo với AI
              </button>
            )}
            <button className="primary" onClick={() => create()}>
              <Plus size={19} />
              Tạo bài viết
            </button>
          </div>
        </header>
        {!!waiting.length && (
          <button
            className="pendingPosts row spread"
            onClick={() => {
              navigate(1);
              choose("manual");
              query("");
              select("");
            }}
          >
            <span>{waiting.length} bài cần hoàn tất</span>
            <span className="row">
              Xem bài <ArrowRight size={16} />
            </span>
          </button>
        )}
        {page === 0 && (
          <>
            <div className="toolbar row spread">
              <div className="row left">
                <button className="border" onClick={() => pick(today())}>
                  Hôm nay
                </button>
                <div className="row steps">
                  <button
                    className="icon"
                    aria-label="Trước"
                    onClick={() => shift(-1)}
                  >
                    <ChevronLeft />
                  </button>
                  <button
                    className="icon"
                    aria-label="Sau"
                    onClick={() => shift(1)}
                  >
                    <ChevronRight />
                  </button>
                </div>
                <label className="monthTitle row">
                  Tháng {+date.slice(5, 7)}, {date.slice(0, 4)}
                  <ChevronDown size={16} />
                  <input
                    aria-label="Chọn ngày"
                    type="date"
                    value={date}
                    onClick={(e) => e.target.showPicker?.()}
                    onChange={(e) => e.target.value && pick(e.target.value)}
                  />
                </label>
              </div>
              <div className="row right">
                {channelFilter}
                <div className="inputButton">
                  <select
                    value={view}
                    aria-label="Khoảng thời gian"
                    onChange={(e) => show(e.target.value)}
                  >
                    <option>Tuần</option>
                    <option>Tháng</option>
                  </select>
                  <ChevronDown size={15} />
                </div>
                <div className="row switch">
                  <button
                    className={!list ? "on" : ""}
                    title="Lịch"
                    onClick={() => toggle(false)}
                  >
                    <CalendarDays size={17} />
                  </button>
                  <button
                    className={list ? "on" : ""}
                    title="Danh sách"
                    onClick={() => toggle(true)}
                  >
                    <List size={18} />
                  </button>
                </div>
              </div>
            </div>
            {!list && (
              <div className="scroll">
                <section
                  className={
                    "calendar " + (view === "Tháng" ? "month" : "week")
                  }
                >
                  {dates.map((day, i) => (
                    <div
                      key={day}
                      className={
                        "day " +
                        (day === today() ? "today " : "") +
                        (day.slice(5, 7) !== date.slice(5, 7) ? "other" : "")
                      }
                    >
                      <div className="dayhead">
                        {i < 7 && <span>{days[i]}</span>}
                        <b>{+day.slice(-2)}</b>
                      </div>
                      <div className="slots">
                        {visible
                          .filter((p) => p.time.startsWith(day))
                          .map((p) => card(p, view === "Tháng"))}
                        <button
                          className="new"
                          title={"Thêm bài ngày " + pretty(day)}
                          onClick={() => create(day)}
                        >
                          <Plus size={17} />
                        </button>
                      </div>
                    </div>
                  ))}
                </section>
              </div>
            )}
            <div className="legend row">
              {Object.entries(statuses)
                .filter(
                  ([s]) =>
                    ["published", "scheduled", "draft"].includes(s) ||
                    posts.some((p) => p.status === s),
                )
                .map(([s, label]) => (
                  <button
                    key={s}
                    className={status === s ? "selected" : ""}
                    onClick={() => choose(s === status ? "" : s)}
                  >
                    <i className={s} />
                    {label}
                  </button>
                ))}
              <span className="row zone">
                <Globe size={14} />
                GMT+7
              </span>
            </div>
          </>
        )}
        {page === 1 && (
          <div className="toolbar row">
            <label className="row search">
              <Search size={17} />
              <input
                placeholder="Tìm bài viết"
                value={search}
                onChange={(e) => query(e.target.value)}
              />
            </label>
            {channelFilter}
            <select value={status} onChange={(e) => choose(e.target.value)}>
              <option value="">Tất cả trạng thái</option>
              {Object.entries(statuses).map(([s, label]) => (
                <option key={s} value={s}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
        {(page === 1 || (page === 0 && list)) && (
          <div className="list">
            {visible.length ? (
              visible.map((p) => card(p))
            ) : (
              <p className="empty">Không có bài viết phù hợp.</p>
            )}
          </div>
        )}
        {page === 2 && <Library {...ctx} />}
        {page === 3 && (
          <div className="panel">
            <Studio {...ctx} />
          </div>
        )}
        {page === 4 && (
          <div className="panel">
            <Connections {...ctx} manage />
          </div>
        )}
      </main>
      {panel && (
        <Modal
          key={panel}
          title={titles[panel]}
          close={() => !busy && open("")}
        >
          {panel === "editor" && <Editor {...ctx} />}
          {panel === "ai" && <Studio {...ctx} />}
          {panel === "connect" && <Connections {...ctx} />}
          {panel === "workspace" && (
            <div className="stack">
              {[true, false].map((d) => (
                <button
                  className="border"
                  key={String(d)}
                  onClick={() => switchMode(d)}
                >
                  {d ? <Coffee /> : <Layers3 />}
                  {d ? "Mộc Coffee · Dữ liệu mẫu" : name + " · Kênh thật"}
                  {d === demo && <Check />}
                </button>
              ))}
              <p>
                Bài trong không gian mẫu chỉ mô phỏng lịch đăng. Chọn không gian
                cá nhân để quản lý kênh thật và bản nháp từ MCP.
              </p>
            </div>
          )}
          {panel === "settings" && (
            <div className="stack">
              <label>
                Tên không gian cá nhân
                <input
                  defaultValue={name}
                  maxLength={40}
                  onChange={(e) => {
                    localStorage.workspace = e.target.value.trim() || "Của tôi";
                    rename(localStorage.workspace);
                  }}
                />
              </label>
              <p>Múi giờ đăng bài GMT+7 · Việt Nam</p>
              <button className="border" onClick={() => switchMode(false, 4)}>
                Quản lý kênh thật
                <ArrowRight />
              </button>
              <button className="border" onClick={() => open("mcp")}>
                Cấu hình MCP và AI
                <ArrowRight />
              </button>
            </div>
          )}
          {panel === "mcp" && (
            <McpSetup config={data.config} switchMode={switchMode} />
          )}
        </Modal>
      )}
      {message &&
        (!panel ? (
          <div className="toast">{message}</div>
        ) : (
          <DialogToast message={message} />
        ))}
    </div>
  );
}
import { createPortal } from "react-dom";
function DialogToast({ message }) {
  const dialog = document.querySelector("dialog");
  return dialog
    ? createPortal(
        <div role="alert" className="toast">
          {message}
        </div>,
        dialog,
      )
    : null;
}
createRoot(document.querySelector("#root")).render(<App />);
