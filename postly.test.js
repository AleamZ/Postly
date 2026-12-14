import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
process.env.POSTLY_DIR = mkdtempSync(join(tmpdir(), "postly-test-"));
const {
  db,
  root,
  addChannel,
  saveLogin,
  channels,
  save,
  posts,
  getPost,
  removeChannel,
  storeImage,
  readMedia,
} = await import("./db.js");
const { tick } = await import("./publish.js");
const { newBrief, briefs, removeBrief } = await import("./briefs.js");
const { checkAccount, accountChecks } = await import("./accounts.js");
const { secret } = await import("./db.js");
test("Private Facebook posts keep their audience and reject other channels", () => {
  const fb = saveLogin({
    platform: "Facebook cá nhân",
    name: "@private",
    target: "private",
    provider: "browser",
    token: "mock",
  });
  const other = saveLogin({
    platform: "Instagram cá nhân",
    name: "@other",
    target: "other",
    provider: "browser",
    token: "mock",
  });
  const input = {
    text: "Chỉ mình tôi",
    channels: [fb],
    facebookOnlyMe: true,
    autoPersonal: true,
  };
  const draft = save(input);
  assert.equal(getPost(draft.id).facebookOnlyMe, true);
  for (const channels of [[], [other], [fb, other]])
    assert.throws(() => save({ ...input, channels }), /Chỉ mình tôi/);
  assert.throws(
    () => save({ ...draft, facebookOnlyMe: undefined }),
    /Chỉ mình tôi/,
  );
  assert.throws(
    () => save({ ...input, facebookOnlyMe: "true" }),
    /Chỉ mình tôi/,
  );
  assert.equal(
    save({ ...draft, facebookOnlyMe: false }).facebookOnlyMe,
    undefined,
  );
  removeChannel(fb);
  removeChannel(other);
});
test("read-only verification and token renewal preserve scheduled posts", async () => {
  const id = addChannel({
    name: "Page",
    platform: "Facebook",
    token: "first",
    target: "12345",
  });
  const p = save(
    { text: "Bài test", channels: [id], time: "2099-01-01T09:00" },
    false,
    "scheduled",
  );
  const read = async (url, { method, headers }) => {
    assert.equal(method, "GET");
    assert.ok(url.endsWith("/me?fields=id,name,category"));
    return Response.json({
      name: "Mộc",
      category: "Coffee",
      id: headers.Authorization === "Bearer wrong" ? "777" : "12345",
    });
  };
  await checkAccount({ id }, read);
  assert.equal(accountChecks()[id].name, "Mộc");
  await assert.rejects(
    checkAccount({ id, token: "wrong" }, read),
    /không khớp/,
  );
  assert.equal(secret(id).token, "first");
  await checkAccount({ id, token: "renewed" }, read);
  assert.equal(secret(id).token, "renewed");
  assert.equal(getPost(p.id).channels[0], id);
  assert.equal(getPost(p.id).status, "scheduled");
  assert.ok(!JSON.stringify(accountChecks()).includes("renewed"));
});
test("Zalo OA identity and Telegram posting permission are checked without posting", async () => {
  const id = addChannel({
    name: "OA",
    platform: "Zalo OA",
    token: "test-key",
    target: "",
  });
  const res = await checkAccount({ id }, async (url, { headers }) => {
    assert.equal(headers.access_token, "test-key");
    return Response.json({ error: 0, data: { oaid: "123", name: "Mộc OA" } });
  });
  assert.equal(res.identity, "123");
  await assert.rejects(
    checkAccount({ id, token: "switch" }, async () =>
      Response.json({ error: 0, data: { oaid: "987", name: "Other" } }),
    ),
  );
  const bot = addChannel({
    name: "Group",
    platform: "Telegram",
    token: "123:private",
    target: "@group",
  });
  const result = await checkAccount({ id: bot }, async (url, { method }) => {
    assert.equal(method, "GET");
    return Response.json({
      result: url.includes("getChatMember")
        ? { status: "administrator", can_post_messages: false }
        : { id: 123, type: "channel" },
    });
  });
  assert.ok(!result.ok && result.note.includes("quyền đăng"));
  assert.ok(!JSON.stringify(result).includes("private"));
  const ig = addChannel({
    name: "IG",
    platform: "Instagram",
    token: "ig",
    target: "123",
  });
  const missing = await checkAccount({ id: ig }, async (url) =>
    Response.json(
      url.endsWith("permissions")
        ? { data: [] }
        : { id: "123", username: "user" },
    ),
  );
  assert.ok(!missing.ok && missing.note.includes("instagram_content_publish"));
});
test.after(() => {
  db.close();
  rmSync(process.env.POSTLY_DIR, { recursive: true, force: true });
});
test("demo never sends, including immediate posts", async () => {
  const p = save({ text: "Test", channels: ["sample-0"] }, true, "now");
  let calls = 0;
  await tick(() => calls++);
  assert.equal(calls, 0);
  assert.equal(getPost(p.id).status, "published");
  assert.throws(() =>
    save({ text: "Hi", channels: ["sample-0"] }, false, "now"),
  );
});
test("publish to multiple networks once and keep failures separate", async () => {
  const image = await storeImage(
    Buffer.from(readMedia("/sample/0.jpg")).toString("base64"),
  );
  const fb = addChannel({
    name: "Test",
    platform: "Facebook",
    token: "secret123",
    target: "123",
  });
  const hook = addChannel({
    name: "My hook",
    platform: "TikTok",
    token: "hidden",
    target: "https://example.org",
  });
  const zalo = addChannel({
    name: "Test",
    platform: "Zalo OA",
    token: "hidden",
    target: "",
  });
  const tg = addChannel({
    name: "Test",
    platform: "Telegram",
    token: "123:abc",
    target: "@test",
  });
  assert.ok(!JSON.stringify(channels(false)).includes("secret123"));
  assert.throws(() =>
    save({ text: "Test", channels: [zalo], image }, false, "now"),
  );
  assert.throws(() =>
    save(
      { text: "Test", channels: [fb], time: "2020-01-01T00:00" },
      false,
      "scheduled",
    ),
  );
  const p = save(
    { text: "Test", channels: [fb, hook, tg, fb], image },
    false,
    "now",
  );
  const q = save(
    { text: "Test", channels: [zalo], image: "https://example.org/cover.jpg" },
    false,
    "now",
  );
  assert.throws(() => removeChannel(fb));
  const requests = [];
  async function fake(url, { headers, body }) {
    requests.push({ url, headers, body });
    if (url.includes("telegram"))
      return new Response("Forbidden", { status: 403 });
    return Response.json({ id: 1, error: 0 });
  }
  await Promise.all([tick(fake), tick(fake)]);
  await tick(fake);
  assert.equal(requests.length, 4);
  assert.equal(
    requests.find((r) => r.url.includes("facebook")).body.get("source").type,
    "image/jpeg",
  );
  assert.equal(getPost(p.id).status, "failed");
  assert.equal(getPost(p.id).results[fb].status, "published");
  assert.equal(getPost(p.id).results[hook].status, "accepted");
  assert.equal(getPost(q.id).status, "accepted");
  assert.equal(getPost(p.id).results[tg].message, "HTTP 403");
});
test("Instagram requires a public image and publishes only after processing", async () => {
  const ig = addChannel({
    name: "Test",
    platform: "Instagram",
    token: "secret123",
    target: "123",
  });
  assert.throws(() => save({ text: "test", channels: [ig] }, false, "now"));
  const p = save(
    { text: "test", channels: [ig], image: "https://example.org/image.jpg" },
    false,
    "now",
  );
  const requests = [];
  await tick(async (url, options) => {
    requests.push({ url, ...options });
    return Response.json(
      url.includes("status_code") ? { status_code: "FINISHED" } : { id: "789" },
    );
  });
  assert.equal(requests.length, 3);
  assert.equal(requests[2].body.get("creation_id"), "789");
  assert.equal(getPost(p.id).status, "published");
});
test("MCP stdio client creates only private drafts with no network access", async () => {
  const client = new Client({ name: "verify", version: "1.0.0" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [join(root, "mcp.js")],
    env: {
      POSTLY_DIR: process.env.POSTLY_DIR,
      MCP_ALLOW_IMAGE_GENERATION: "0",
    },
  });
  await client.connect(transport);
  try {
    const tools = await client.listTools();
    assert.equal(
      tools.tools.find((t) => t.name === "connection_status")?.annotations
        ?.readOnlyHint,
      true,
    );
    const snapshot = posts(false);
    const ping = await client.callTool({
      name: "connection_status",
      arguments: {},
    });
    assert.deepEqual(JSON.parse(ping.content[0].text), {
      server: "postly",
      status: "ok",
      channelCount: channels(false).length,
    });
    assert.deepEqual(posts(false), snapshot);
    assert.ok(!tools.tools.some((t) => /publish|schedule/.test(t.name)));
    assert.ok(
      (await client.listPrompts()).prompts.some(
        (p) => p.name === "marketing_post",
      ),
    );
    const r = await client.callTool({
      name: "create_draft",
      arguments: {
        text: "MCP bài mới",
        imagePrompt: "Photo",
        status: "scheduled",
      },
    });
    assert.ok(!r.isError, JSON.stringify(r));
    assert.ok(
      posts(false).some(
        (p) => p.text === "MCP bài mới" && p.status === "draft",
      ),
    );
    assert.ok(!posts(true).some((p) => p.text === "MCP bài mới"));
    const brief = newBrief({
      brief: "Ra mắt",
      tone: "Thân thiện",
      count: 2,
      interval: 3,
      targets: [channels(false)[0].id],
      first: "2027-01-30T10:00",
    });
    const pending = await client.callTool({
      name: "list_briefs",
      arguments: {},
    });
    assert.equal(JSON.parse(pending.content[0].text)[0].id, brief.id);
    const item = { text: "Ngày 1", imagePrompt: "Cốc cà phê" };
    const send = (items) =>
      client.callTool({
        name: "complete_brief",
        arguments: { id: brief.id, items },
      });
    const before = posts(false).length;
    assert.ok((await send([item])).isError);
    assert.ok((await send([item, { ...item, image: "/invalid" }])).isError);
    assert.equal(posts(false).length, before);
    assert.equal(briefs()[0].status, "pending");
    const items = [item, { ...item, text: "Ngày 2" }];
    const done = await send(items);
    assert.ok(!done.isError, JSON.stringify(done));
    assert.deepEqual(done, await send(items));
    assert.equal(posts(false).length, before + 2);
    const drafts = briefs()[0].posts.map(getPost);
    assert.equal(drafts[1].time, "2027-02-02T10:00");
    assert.ok(
      drafts.every((p) => p.status === "draft" && p.channels.length === 1),
    );
    removeBrief(brief.id);
    assert.ok((await send(items)).isError);
  } finally {
    await client.close();
  }
});
