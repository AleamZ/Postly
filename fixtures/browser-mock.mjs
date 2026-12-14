// Only imported by the isolated server for check-browser.mjs.
import { chromium } from "playwright-core";
import { personalFixture } from "./personal-mock.mjs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { tmpdir } from "node:os";
if (!process.env.POSTLY_DIR?.startsWith(path.join(tmpdir(), "postly-browser-")))
  throw Error("Use a temporary test profile");
const launch = chromium.launchPersistentContext.bind(chromium);
chromium.launchPersistentContext = async (dir, options) => {
  const context = await launch(dir, {
    ...options,
    headless: true,
    serviceWorkers: "block",
  });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    const fixture = personalFixture(
      url,
      options.headless,
      readFileSync(path.join(process.env.POSTLY_DIR, "mode"), "utf8"),
    );
    if (fixture)
      return route.fulfill({
        contentType: "text/html; charset=utf-8",
        body: fixture,
      });
    if (
      !["https://business.facebook.com", "https://oa.zalo.me"].includes(
        url.origin,
      )
    )
      return route.abort();
    const fb = url.hostname === "business.facebook.com";
    const mode = readFileSync(
      path.join(process.env.POSTLY_DIR, "mode"),
      "utf8",
    );
    const name = fb
      ? "Cà phê Facebook"
      : mode === "wrong"
        ? "OA khác"
        : "Cà phê Zalo";
    return route.fulfill({
      contentType: "text/html; charset=utf-8",
      body:
        '<!doctype html><meta charset="utf-8">' +
        '<header><b class="account-name">' +
        name +
        "</b></header>" +
        '<button id="create">' +
        (fb ? "Tạo bài viết" : "Soạn bài viết mới") +
        "</button><main></main>" +
        "<script>if(" +
        options.headless +
        ' && !localStorage.getItem("testLogin") || "' +
        mode +
        '"==="expired"){history.replaceState(null,"","/login");document.body.innerHTML="Login"}else{' +
        'localStorage.setItem("testLogin","yes");' +
        (fb
          ? 'history.replaceState(null,"","/latest/home?asset_id=123456");'
          : "") +
        'document.querySelector("#create").onclick=()=>{document.querySelector("main").innerHTML=' +
        JSON.stringify(
          (fb
            ? '<button aria-label="Đăng lên"><span>' +
              name +
              "</span>" +
              (mode === "crosspost" ? "<br>Instagram" : "") +
              "</button>"
            : '<input name="title" placeholder="Tiêu đề">') +
            '<div contenteditable="true" role="textbox"></div><input type="file" accept="image/*" onchange="document.querySelector(\'img\').src=window.URL.createObjectURL(this.files[0])"><img width="200">' +
            '<button id="publish">' +
            (fb ? "Đăng" : "Xuất bản") +
            "</button>",
        ) +
        ';document.querySelector("#publish").onclick=()=>{if(!document.querySelector("[contenteditable]").innerText.includes("Ưu đãi")||!document.querySelector("img").naturalWidth)return;' +
        (fb
          ? 'document.querySelector("main").innerHTML="Đã đăng bài viết"'
          : 'if(document.querySelector("input").value==="Ưu đãi"){document.querySelector("main").innerHTML="Xuất bản bài viết thành công"}') +
        "}}}</script>",
    });
  });
  return context;
};
