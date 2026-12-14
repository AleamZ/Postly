import express from "express";
import { z } from "zod";
import path from "node:path";
import {
  root,
  db,
  posts,
  channels,
  addChannel,
  removeChannel,
  getPost,
  save,
  library,
  readMedia,
  storeImage,
  requireThat,
  loginInfo,
} from "./db.js";
import { setupLogin } from "./oauth.js";
import {
  browserOptions,
  defaultBrowser,
  oldDefault,
} from "./browser-options.js";
import {
  browserAction,
  browserPending,
  restorePending,
  loginLinks,
  openPersonalEditor,
  openEditors,
  closePersonalEditor,
  checkBrowser,
  isBrowser,
  removeBrowser,
} from "./browser.js";
import { configList } from "./oauth-config.js";
import { tick, recover, manualPost, markPosted } from "./publish.js";
import { generate } from "./ai.js";
import { accountChecks, checkAccount, botKey, attachBot } from "./accounts.js";
import { briefs, newBrief, removeBrief } from "./briefs.js";
const port = Number(process.env.PORT || 4173);
const app = express();
if (!process.argv.includes("--prod")) {
  const { build } = await import("vite");
  await build();
}
app.use((req, res, next) => {
  if (
    !["localhost:" + port, "127.0.0.1:" + port].includes(req.headers.host) ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return res.sendStatus(403);
  if (req.method === "POST" && !req.is("application/json"))
    return res.sendStatus(415);
  res
    .set("X-Content-Type-Options", "nosniff")
    .set("X-Frame-Options", "DENY")
    .set("Referrer-Policy", "no-referrer");
  res.set(
    "Content-Security-Policy",
    "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; frame-ancestors 'none'; base-uri 'none'",
  );
  next();
});
app.use(express.json({ limit: "12mb" }));
setupLogin(app);
app.get("/api/state", (req, res) => {
  const demo = req.query.demo === "1";
  res.set("Cache-Control", "no-store").json({
    posts: posts(demo),
    channels: channels(demo),
    logins: demo ? {} : loginInfo(),
    browserPending: demo ? null : browserPending(),
    browsers: demo
      ? null
      : { options: browserOptions, defaultBrowser, oldDefault, loginLinks },
    openEditors: demo ? {} : openEditors(),
    telegram: !!botKey(),
    providers: demo ? {} : configList("http://" + req.headers.host),
    checks: demo ? {} : accountChecks(),
    briefs: demo ? [] : briefs(),
    media: library(demo),
    ai: !!process.env.OPENAI_API_KEY,
    config: {
      mcpServers: {
        postly: {
          command: process.execPath,
          args: [path.join(root, "mcp.js")],
        },
      },
    },
  });
});
app.get("/media/:id", (req, res) => {
  const bytes = readMedia("/media/" + req.params.id);
  if (!bytes) return res.sendStatus(404);
  res.type("image/jpeg").send(Buffer.from(bytes));
});
app.post("/api/:action", async (req, res) => {
  const body = req.body;
  const demo = z.boolean().optional().parse(body.demo);
  switch (req.params.action) {
    case "browser":
      requireThat(!demo, "Hãy chuyển sang không gian cá nhân.");
      return res.json(await browserAction(body));
    case "open-personal":
      return res.json(
        await openPersonalEditor(
          manualPost(body.id, body.channel),
          body.channel,
        ),
      );
    case "close-personal":
      await closePersonalEditor(body.id, body.channel);
      break;
    case "confirm-personal":
      return res.json(markPosted(body.id, body.channel));
    case "connect":
      return res.json({ id: addChannel(body) });
    case "telegram":
      return res.json({ id: await attachBot(body) });
    case "check":
      if (isBrowser(body.id)) return res.json(await checkBrowser(body.id));
      return res.json(await checkAccount(body));
    case "brief":
      return res.json(newBrief(body));
    case "remove-brief":
      removeBrief(body.id);
      break;
    case "disconnect":
      if (isBrowser(body.id)) {
        await removeBrowser(body.id);
        break;
      }
      removeChannel(z.string().parse(body.id));
      db.prepare("DELETE FROM checks WHERE channel=?").run(body.id);
      break;
    case "posts": {
      const action = z.enum(["now", "draft", "scheduled"]).parse(body.action);
      const post = save(body.post, z.boolean().parse(demo), action);
      if (action === "now") queueMicrotask(runQueue);
      return res.json(post);
    }
    case "delete": {
      const p = getPost(z.string().parse(body.id));
      requireThat(
        p && p.demo === demo && p.status !== "sending",
        "Không thể xóa lúc này.",
      );
      db.prepare("DELETE FROM posts WHERE id=?").run(p.id);
      break;
    }
    case "upload":
      return res.json({
        image: await storeImage(body.data, z.boolean().parse(demo)),
      });
    case "generate":
      return res.json(
        await generate(
          z.string().min(1).max(5000).parse(body.prompt),
          z.boolean().parse(body.image),
          z.boolean().parse(demo),
        ),
      );
    default:
      return res.sendStatus(404);
  }
  res.json({ ok: true });
});
app.use(express.static(path.join(root, "dist")));
app.use((err, req, res, next) =>
  res.status(400).json({
    error:
      err instanceof z.ZodError
        ? "Kiểm tra các trường bắt buộc, ngày giờ và độ dài nội dung."
        : err.message.slice(0, 200),
  }),
);
let running = false;
async function runQueue() {
  if (running) return;
  running = true;
  try {
    await tick();
  } catch (e) {
    console.error("Queue:", e.message);
  } finally {
    running = false;
  }
}
app.listen(port, "127.0.0.1", () => {
  restorePending();
  console.log("Postly http://127.0.0.1:" + port);
  recover();
  runQueue();
  setInterval(runQueue, 5000);
});
