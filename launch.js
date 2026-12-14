import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
if (existsSync(".env")) process.loadEnvFile(".env");
const port = Number(process.env.PORT || 4173);
const base = "http://127.0.0.1:" + port;
async function ready() {
  try {
    const response = await fetch(base + "/api/state?demo=1", {
      signal: AbortSignal.timeout(1500),
      redirect: "error",
    });
    const body = await response.json();
    if (!body.config?.mcpServers?.postly) throw Error("Not Postly");
    return true;
  } catch {
    return false;
  }
}
if (!(await ready())) {
  console.log("Đang mở Postly. Giữ cửa sổ này để chạy lịch đăng.");
  if (existsSync("dist/index.html")) process.argv.push("--prod");
  await import("./server.js");
  for (let attempt = 0; attempt < 40 && !(await ready()); attempt++)
    await delay(250);
}
if (!(await ready())) throw Error("Không thể mở " + base);
console.log("Postly · " + base);
if (process.platform === "win32" && !process.argv.includes("--no-browser")) {
  const explorer = spawn("explorer.exe", [base], {
    windowsHide: true,
    stdio: "ignore",
  });
  explorer.on("error", () => console.log("Mở trình duyệt tại " + base));
  explorer.unref();
}
