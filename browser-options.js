import { chromium } from "playwright-core";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";

// Only server-discovered installations can be launched. No client paths or flags.
const installed = new Map();
function register(id, label, paths) {
  const executablePath = paths.find((file) => file && existsSync(file));
  if (executablePath) installed.set(id, { id, label, executablePath });
}
const bundled = chromium.executablePath();
const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const roots = [
  process.env.ProgramFiles,
  process.env["ProgramFiles(x86)"],
  process.env.LOCALAPPDATA,
].filter(Boolean);
const paths = (relative) => roots.map((base) => path.join(base, relative));
register(
  "chrome",
  "Google Chrome",
  windows
    ? paths("Google/Chrome/Application/chrome.exe")
    : mac
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
      : ["/opt/google/chrome/chrome", "/usr/bin/google-chrome"],
);
register(
  "msedge",
  "Microsoft Edge",
  windows
    ? paths("Microsoft/Edge/Application/msedge.exe")
    : mac
      ? ["/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
      : ["/opt/microsoft/msedge/msedge", "/usr/bin/microsoft-edge"],
);
if (windows) {
  register("opera-gx", "Opera GX", [
    ...paths("Programs/Opera GX/opera.exe"),
    ...paths("Opera GX/opera.exe"),
  ]);
  register("opera", "Opera", [
    ...paths("Programs/Opera/opera.exe"),
    ...paths("Opera/opera.exe"),
  ]);
  register(
    "coccoc",
    "Cốc Cốc",
    paths("CocCoc/Browser/Application/browser.exe"),
  );
  register(
    "brave",
    "Brave",
    paths("BraveSoftware/Brave-Browser/Application/brave.exe"),
  );
}
function cachedChromium() {
  if (!windows || existsSync(bundled)) return [];
  const cache = path.resolve(bundled, "../../..");
  try {
    return readdirSync(cache)
      .filter((item) => /^chromium-\d+$/.test(item))
      .sort((a, b) => Number(b.slice(9)) - Number(a.slice(9)))
      .map((item) => path.join(cache, item, "chrome-win64", "chrome.exe"));
  } catch {
    return [];
  }
}
register("chromium", "Chromium", [
  bundled,
  ...cachedChromium(),
  ...(!windows ? ["/usr/bin/chromium", "/usr/bin/chromium-browser"] : []),
]);
// Keep the previous automatic launcher for profiles created before browser selection.
export const oldDefault = existsSync(bundled)
  ? "chromium"
  : windows &&
      !existsSync("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe")
    ? "msedge"
    : "chrome";
export const browserOptions = Array.from(
  installed.values(),
  ({ id, label }) => ({ id, label }),
);
export const defaultBrowser = installed.has(oldDefault)
  ? oldDefault
  : browserOptions[0]?.id;
export const installation = (id) => installed.get(id);
