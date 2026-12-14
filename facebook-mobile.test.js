import test from "node:test";
import assert from "node:assert/strict";
import { chromium, devices } from "playwright-core";
import { publishMobilePrivate, mobileProfile } from "./facebook-mobile.js";

const profile = `<!doctype html><meta charset=utf-8>
<button aria-label="Chỉnh sửa trang cá nhân">Sửa</button>
<h1>Lan Test</h1>
<div aria-label="Chỉnh sửa ảnh đại diện"><img src="/profile-picture.jpg" width="55" height="55"></div>
<div role="button" aria-label="Bạn đang nghĩ gì?" onclick="location.href='/composer/'">Tạo bài</div>
<div id="list"></div>
<script>
if(sessionStorage.sent||sessionStorage.mode==='duplicate'){
 const label=sessionStorage.mode==="public"?"Công khai":"Chỉ mình tôi";
 document.getElementById("list").innerHTML='<div aria-label="Ảnh đại diện của Lan Test">Lan Test</div><div aria-label="5 phút trước, '+label+'">5 phút</div><div>Thử bài</div>';
}
</script>`;
const compose = `<!doctype html><meta charset=utf-8>
<section id="form">
<div aria-label="Ảnh đại diện của Lan Test"><img src="/profile-picture.jpg" width="48" height="48"></div>
<div>Lan Test</div>
<div role=button id="audience" onclick="pick()">Công khai</div>
<div role=textbox contenteditable=true style="height:60px"></div>
<div role=button aria-label="Đăng" onclick="sessionStorage.sent=Number(sessionStorage.sent||0)+1;location.href='/lan/'">Đăng</div>
</section>
<section id="picker" hidden><div>Ai có thể xem bài viết của bạn?</div>
<div role=button aria-label="Xem tất cả" onclick="radio.hidden=false">Xem tất cả</div>
<div hidden id="radio" role=radio aria-label="Chỉ mình tôi" aria-checked=false onclick="selectMe()">Chỉ mình tôi</div>
<div role=checkbox id="defaults" aria-checked=true aria-label="Đặt làm đối tượng mặc định.">Mặc định</div>
<div role=button aria-label="Xong" onclick="done()">Xong</div>
</section>
<script>
const mode=sessionStorage.mode;
if(mode==='owner')document.querySelector('img').src='/different-photo.jpg';
function draw(value){audience.textContent=value;audience.setAttribute("aria-label",value+". Nhấn đúp để thay đổi đối tượng của bài viết cụ thể này")}
draw("Công khai");
function pick(){
 form.hidden=true;picker.hidden=false;
 if(mode==="reset" && document.querySelector("[role=textbox]").innerText.trim())radio.setAttribute("aria-checked","false");
}
function selectMe(){
 radio.setAttribute("aria-checked","true");
 if(mode!=="default")defaults.setAttribute("aria-checked","false");
}
function done(){form.hidden=false;picker.hidden=true;draw("Chỉ mình tôi")}
</script>`;
test(
  "Facebook mobile private composer",
  { skip: !process.env.CHROME_PATH },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
    });
    t.after(() => browser.close());
    const page = await browser.newPage({
      ...devices["Pixel 7"],
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(3500);
    await page.route("**/*", (route) => {
      const path = new URL(route.request().url()).pathname;
      const html =
        path === "/lan/"
          ? profile
          : path === "/composer/"
            ? compose
            : path === "/"
              ? '<div role="button" aria-label="Đi tới trang cá nhân" onclick="location.href=\'/lan/\'">Hồ sơ</div>'
              : null;
      return html
        ? route.fulfill({ body: html, contentType: "text/html; charset=utf-8" })
        : route.abort();
    });
    const account = {
      id: "id",
      target: "lan",
      platform: "Facebook cá nhân",
      name: "@lan",
    };
    const post = {
      text: "Thử bài",
      channels: ["id"],
      autoPersonal: true,
      facebookOnlyMe: true,
    };
    for (const [mode, reason] of Object.entries({
      duplicate: /trùng/,
      owner: /Tác giả/,
      default: /Chỉ mình tôi/,
      reset: /Chỉ mình tôi/,
      public: /sau khi gửi/,
      success: null,
    })) {
      await t.test(mode, async () => {
        await page.goto("https://www.facebook.com/");
        await page.evaluate((mode) => {
          sessionStorage.clear();
          sessionStorage.mode = mode;
        }, mode);
        await mobileProfile(page, account);
        const result = publishMobilePrivate(page, account, post);
        if (reason) await assert.rejects(result, reason);
        else assert.equal((await result).status, "published");
        assert.equal(
          await page.evaluate(() => Number(sessionStorage.sent || 0)),
          ["public", "success"].includes(mode) ? 1 : 0,
        );
      });
    }
  },
);
