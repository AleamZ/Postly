import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import express from "express";
import { once } from "node:events";
process.env.POSTLY_DIR = mkdtempSync(join(tmpdir(), "postly-oauth-"));
const { db, secret, channels, saveLogin, save, getPost, loginInfo } =
  await import("./db.js");
const { setupLogin } = await import("./oauth.js");
const { configure, configList } = await import("./oauth-config.js");
const { providers, discover, authorize, credentials } =
  await import("./providers.js");
const { publishSocial } = await import("./social.js");
const server = express();
server.use(express.json());
let calls = 0;
const mock = async (url, options = {}) => {
  calls++;
  const u = new URL(url);
  const reply = Response.json;
  if (
    u.pathname.endsWith("access_token") ||
    u.pathname.endsWith("accessToken") ||
    u.pathname.endsWith("/token") ||
    u.pathname.endsWith("/token/")
  )
    return reply({
      access_token: "user-token",
      expires_in: 7200,
      refresh_token: "renewal",
    });
  if (u.pathname.endsWith("me/accounts"))
    return reply({
      data: [
        {
          name: "Page",
          id: "101",
          access_token: "page-token",
          instagram_business_account: { id: "123", username: "cafe" },
        },
        { name: "Next", id: "102", access_token: "page-token2" },
      ],
    });
  if (u.pathname.endsWith("me/permissions"))
    return reply({
      data: ["pages_manage_posts", "instagram_content_publish"].map(
        (permission) => ({ status: "granted", permission }),
      ),
    });
  if (u.pathname.endsWith("getoa"))
    return reply({ error: 0, data: { oaid: "123", name: "OA" } });
  if (u.hostname === "open.tiktokapis.com")
    return reply({
      error: { code: "ok" },
      data: { user: { open_id: "123", display_name: "Tok" } },
    });
  if (u.hostname === "api.linkedin.com")
    return reply({ sub: "123", name: "Owner" });
  if (u.hostname === "youtube.googleapis.com")
    return reply({ items: [{ id: "123", snippet: { title: "Studio" } }] });
  if (u.hostname === "api.x.com")
    return reply({ data: { id: "123", username: "name" } });
  if (u.pathname.endsWith("/me")) return reply({ id: "123", username: "name" });
  throw Error("Unexpected request");
};
setupLogin(server, mock);
server.use((err, req, res, next) =>
  res.status(400).json({ error: err.message }),
);
const instance = server.listen(0, "127.0.0.1");
await once(instance, "listening");
const origin = "http://127.0.0.1:" + instance.address().port;
test.after(() => {
  instance.close();
  db.close();
  rmSync(process.env.POSTLY_DIR, { recursive: true, force: true });
});
const call = (path, cookie = "", body) =>
  fetch(origin + "/oauth/" + path, {
    headers: { origin, cookie, "Content-Type": "application/json" },
    redirect: "manual",
    ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
  });
for (const [provider, spec] of Object.entries(providers)) {
  configure({ provider, id: "123", appSecret: "client-secret" }, origin);
  for (const platform of spec.platforms)
    test(
      "authorization and account discovery for " +
        platform +
        " via " +
        provider,
      async () => {
        const flow = {
          provider,
          platform,
          config: {
            id: "123",
            appSecret: "client-secret",
            redirect: origin + "/oauth/callback/" + provider,
          },
          verifier: "d".repeat(50),
          state: "nonce",
        };
        const url = new URL(authorize(flow));
        assert.equal(url.searchParams.get("state"), "nonce");
        assert.equal(
          url.searchParams.get("redirect_uri"),
          flow.config.redirect,
        );
        assert.ok(!url.href.includes("client-secret"));
        if (["zalo", "x", "google"].includes(provider))
          assert.equal(url.searchParams.get("code_challenge").length, 43);
        const [c] = await discover(flow, "example", mock);
        assert.equal(c.target, platform === "Facebook" ? "101" : "123");
        assert.equal(
          c.token,
          platform === "Facebook" ? "page-token" : "user-token",
        );
        assert.equal(c.platform, platform);
      },
    );
}
test("callback binds state, provider and browser; selection is one-time and reconnect preserves schedules", async () => {
  assert.ok(!JSON.stringify(configList(origin)).includes("client-secret"));
  const start = await call("start", "", {
    provider: "meta",
    platform: "Facebook",
  });
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const url = new URL((await start.json()).url);
  const state = url.searchParams.get("state");
  const cb = "callback/meta?code=abc&state=" + state;
  const before = calls;
  for (const [path, c] of [
    [cb, ""],
    [cb + "x", cookie],
    [cb.replace("meta", "x"), cookie],
  ]) {
    const response = await call(path, c);
    assert.equal(response.headers.get("location"), "/?login=invalid");
  }
  assert.equal(calls, before);
  assert.equal(
    (await call(cb, cookie)).headers.get("location"),
    "/?login=return",
  );
  assert.equal(
    (await call(cb, cookie)).headers.get("location"),
    "/?login=invalid",
  );
  const pending = await (await call("pending", cookie)).json();
  assert.ok(!JSON.stringify(pending).includes("token"));
  assert.equal(channels(false).length, 0);
  assert.equal((await call("finish", cookie, { keys: ["oops"] })).status, 400);
  const keys = pending.choices.map((c) => c.key);
  const { ids } = await (await call("finish", cookie, { keys })).json();
  assert.equal(ids.length, 2);
  assert.equal((await call("finish", cookie, { keys })).status, 400);
  const p = save(
    { text: "Bài thử", time: "2099-05-05T09:00", channels: [ids[0]] },
    false,
    "scheduled",
  );
  assert.equal(
    saveLogin({ ...secret(ids[0]), token: "updated" }, ids[0]),
    ids[0],
  );
  assert.equal(secret(ids[0]).token, "updated");
  assert.throws(() => saveLogin(secret(ids[1]), ids[0]));
  assert.equal(getPost(p.id).channels[0], ids[0]);
  assert.equal(channels(false).length, 2);
  assert.ok(!JSON.stringify(loginInfo()).includes("updated"));
});
test("denying consent finishes without exchanging code", async () => {
  const start = await call("start", "", {
    provider: "zalo",
    platform: "Zalo OA",
  });
  const state = new URL((await start.json()).url).searchParams.get("state");
  const cookie = start.headers.get("set-cookie").split(";")[0];
  const before = calls;
  await call("callback/zalo?error=denied&state=" + state, cookie);
  assert.ok((await (await call("pending", cookie)).json()).error);
  assert.equal(calls, before);
});
test("rotating refresh credentials are written once during concurrent access", async () => {
  const id = saveLogin({
    platform: "Zalo OA",
    provider: "zalo",
    appId: "123",
    target: "123",
    name: "OA",
    expiresAt: 1,
    refresh: "old-refresh",
    token: "old",
  });
  let n = 0;
  const rotate = async (url, { body, headers }) => {
    n++;
    assert.equal(headers.secret_key, "client-secret");
    assert.equal(body.get("refresh_token"), "old-refresh");
    return Response.json({
      access_token: "new",
      refresh_token: "next",
      expires_in: 90000,
    });
  };
  await Promise.all([credentials(id, rotate), credentials(id, rotate)]);
  assert.equal(n, 1);
  assert.equal(secret(id).refresh, "next");
});
test("new publishing adapters send to the selected service and respect inbox mode", async () => {
  for (const provider of ["google", "tiktok", "threads", "x", "linkedin"]) {
    const result = await publishSocial(
      {
        text: "hello",
        image: provider === "tiktok" ? "https://example.org/1.jpg" : "",
      },
      { provider, target: "123", token: "sample" },
      null,
      async (url, opts) => {
        assert.equal(opts.headers.Authorization, "Bearer sample");
        if (provider === "tiktok") {
          assert.equal(JSON.parse(opts.body).post_mode, "MEDIA_UPLOAD");
          return Response.json({
            data: { publish_id: "ok" },
            error: { code: "ok" },
          });
        }
        if (provider === "linkedin") return new Response(null, { status: 201 });
        return Response.json({
          id: "123",
          status: "FINISHED",
          data: { id: "123" },
        });
      },
    );
    assert.equal(
      result.status,
      provider === "tiktok" ? "accepted" : "published",
    );
  }
});
