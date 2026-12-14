import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db, channels, requireThat, saveLogin } from "./db.js";
import { providers, authorize, discover } from "./providers.js";
import { callback, clientConfig, configure } from "./oauth-config.js";

const random = () => randomBytes(32).toString("base64url");
const maxAge = 10 * 60 * 1000;
const origin = (req) => "http://" + req.headers.host;
function relay(url) {
  return (
    '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>Postly</title><p>Đang trở về Postly…</p><script>const dest=new URL(' +
    JSON.stringify(url) +
    '); const params=new URLSearchParams(location.search);for(const k of ["code","state","error","error_reason","oa_id"]){if(params.has(k))dest.searchParams.set(k,params.get(k))}location.replace(dest.href)</script></html>'
  );
}
export function setupLogin(app, request = fetch) {
  const sessions = new Map();
  const cookie = "postly_login";
  const options = { httpOnly: true, sameSite: "lax", path: "/", maxAge };
  const read = (req) =>
    req.headers.cookie
      ?.split(/;\s*/)
      .find((s) => s.startsWith(cookie + "="))
      ?.slice(cookie.length + 1);
  const drop = (req, res) => {
    sessions.delete(read(req));
    res.clearCookie(cookie, { httpOnly: true, sameSite: "lax", path: "/" });
  };
  const find = (req) => {
    const flow = sessions.get(read(req));
    if (flow && flow.end > Date.now() && flow.origin === origin(req))
      return flow;
  };
  const purge = () => {
    for (const [id, f] of sessions) if (f.end < Date.now()) sessions.delete(id);
  };
  setInterval(purge, 30000).unref();
  app.use("/oauth", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (req.method === "POST" && req.headers.origin !== origin(req))
      return res.status(403).json({ error: "Yêu cầu không hợp lệ." });
    next();
  });
  app.get("/oauth/relay/:provider", (req, res) => {
    const { provider } = req.params;
    if (!Object.hasOwn(providers, provider)) return res.sendStatus(404);
    res
      .attachment("postly-" + provider + ".html")
      .type("text/html")
      .send(relay(callback(origin(req), provider)));
  });
  app.post("/oauth/config", (req, res) => {
    configure(req.body, origin(req));
    res.json({ ok: true });
  });
  app.post("/oauth/start", (req, res) => {
    const { provider, platform, channelId } = z
      .object({
        provider: z.enum(Object.keys(providers)),
        platform: z.string(),
        channelId: z.string().uuid().optional(),
      })
      .parse(req.body);
    requireThat(
      providers[provider].platforms.includes(platform),
      "Nền tảng không khớp.",
    );
    if (channelId)
      requireThat(
        channels(false).some(
          (c) => c.id === channelId && c.platform === platform,
        ),
        "Không tìm thấy kênh.",
      );
    const config = clientConfig(provider);
    requireThat(
      config.id && config.appSecret,
      "Cần cấu hình ứng dụng trước khi đăng nhập.",
    );
    config.redirect ||= callback(origin(req), provider);
    const id = random();
    const flow = {
      origin: origin(req),
      state: random(),
      verifier: random(),
      config,
      platform,
      provider,
      channelId,
      end: Date.now() + maxAge,
      step: "login",
    };
    sessions.delete(read(req));
    purge();
    requireThat(sessions.size < 100, "Có quá nhiều lượt đăng nhập đang chờ.");
    sessions.set(id, flow);
    res.cookie(cookie, id, options).json({ url: authorize(flow) });
  });
  app.get("/oauth/callback/:provider", async (req, res) => {
    const flow = find(req);
    const { state, code } = req.query;
    if (
      !flow ||
      flow.provider !== req.params.provider ||
      flow.step !== "login" ||
      typeof state !== "string" ||
      flow.state !== state
    ) {
      return res.redirect(303, "/?login=invalid");
    }
    flow.step = "processing";
    try {
      requireThat(
        !req.query.error &&
          !req.query.error_reason &&
          typeof code === "string" &&
          code.length &&
          code.length < 8192,
        "Đăng nhập bị hủy hoặc chưa cấp quyền. Hãy thử lại.",
      );
      const choices = await discover(flow, code, request);
      if (flow.provider === "zalo" && req.query.oa_id)
        requireThat(
          choices[0].target === req.query.oa_id,
          "OA cấp quyền không khớp.",
        );
      flow.choices = choices.map((account) => ({ key: random(), account }));
      flow.step = "select";
    } catch (e) {
      flow.step = "error";
      flow.error = e.message.includes("://")
        ? "Không thể hoàn tất đăng nhập. Hãy thử lại."
        : e.message.slice(0, 240);
    }
    delete flow.config;
    delete flow.verifier;
    delete flow.state;
    res.redirect(303, "/?login=return");
  });
  app.get("/oauth/pending", (req, res) => {
    const flow = find(req);
    if (!flow || !["error", "select"].includes(flow.step))
      return res.json({
        error: "Phiên đã hết hạn hoặc không khớp. Vui lòng đăng nhập lại.",
      });
    if (flow.error)
      return res.json({ error: flow.error, platform: flow.platform });
    res.json({
      platform: flow.platform,
      channelId: flow.channelId,
      choices: flow.choices.map(({ key, account }) => ({
        key,
        name: account.name,
        target: account.target,
      })),
    });
  });
  app.post("/oauth/finish", (req, res) => {
    const flow = find(req);
    requireThat(flow?.step === "select", "Phiên đăng nhập đã hết hạn.");
    const keys = z.array(z.string()).min(1).max(100).parse(req.body.keys);
    const chosen = flow.choices.filter((c) => keys.includes(c.key));
    requireThat(
      chosen.length === keys.length && (!flow.channelId || chosen.length === 1),
      "Chọn lại tài khoản.",
    );
    db.exec("BEGIN IMMEDIATE");
    try {
      const ids = chosen.map((c) => saveLogin(c.account, flow.channelId));
      db.exec("COMMIT");
      drop(req, res);
      res.json({ ids });
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  });
  app.post("/oauth/cancel", (req, res) => {
    drop(req, res);
    res.json({ ok: true });
  });
}
