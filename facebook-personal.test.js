import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { personalComposer } from "./personal-ui.js";

const mock = `<!DOCTYPE html><meta charset="utf-8"><main>
<h2>Lan Test</h2>
<svg width="160" height="160"><image width="160" height="160" href="/profile-picture.jpg"/></svg>
<button onclick="history.pushState(null,'','/post/create');document.querySelector('dialog').showModal()">Bạn đang nghĩ gì?</button></main>
<dialog>
<section id="composer">Tạo bài viết
<div contenteditable="true" role="textbox"></div>
<button id="audience" onclick="composer.hidden=true;picker.hidden=false">Đối tượng của bài viết Công khai</button>
<button>Chia sẻ lên tin Tắt</button>
<div>Đặt bài viết ở chế độ công khai để chia sẻ</div>
<button id="submit">Đăng</button>
<div><div>Bản xem trước</div><div id="name">Lan Test</div><img width="40" height="40" src="/profile-picture.jpg"><span id="icon" style="display:inline-block;width:12px;height:12px"></span></div>
</section>
<section id="picker" hidden>
<label><input type="radio" name="priv">Chỉ mình tôi</label>
<input type="checkbox">
<button onclick="composer.hidden=false;picker.hidden=true;audience.innerText='Đối tượng của bài viết Chỉ mình tôi';setTimeout(()=>icon.setAttribute('aria-label','Đã chia sẻ với Chỉ mình tôi'),200)">Xong</button>
</section></dialog>
<script>
window.sent=0;
const mode=location.search.slice(1);
if(mode==='default') document.querySelector('input[type=checkbox]').checked=true;
if(mode==='owner')document.querySelector('#name').innerText="Khác";
document.querySelector('[role=textbox]').onblur=()=>{
 if(mode==='reset')audience.innerText='Đối tượng của bài viết Công khai';
 if(mode==='lock')icon.removeAttribute('aria-label');
};
document.querySelector('#submit').onclick=async()=>{
 window.sent++;
 if(mode==='error') await (await fetch('/api/graphql/',{method:'POST'})).json();
 document.body.innerHTML=mode==='error'?' <div>Lỗi thực hiện truy vấn.</div>':'<div>Đã đăng bài viết</div>';
};
</script>`;

test(
  "Professional Facebook composer checks identity, audience and feedback",
  { skip: !process.env.CHROME_PATH },
  async (t) => {
    const browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
    });
    t.after(() => browser.close());
    const page = await browser.newPage();
    page.setDefaultTimeout(2300);
    await page.route("**/*", (route) =>
      route.request().isNavigationRequest()
        ? route.fulfill({ contentType: "text/html", body: mock })
        : route.request().url() === "https://www.facebook.com/api/graphql/"
          ? route.fulfill({
              json: {
                errors: [
                  {
                    code: 1675030,
                    severity: "CRITICAL",
                    message: "A server error field_exception occured.",
                  },
                ],
              },
            })
          : route.abort(),
    );
    const account = {
      platform: "Facebook cá nhân",
      name: "@lan",
      target: "lan",
    };
    for (const [mode, reason] of Object.entries({
      owner: /tác giả/,
      default: /mặc định/,
      reset: /Chỉ mình tôi/,
      lock: /Chỉ mình tôi/,
      error: /truy vấn.*1675030.*field_exception/,
      success: null,
    })) {
      await t.test(mode, async () => {
        await page.goto("https://www.facebook.com/lan/?" + mode);
        const send = personalComposer(
          page,
          account,
          { text: "Thử", facebookOnlyMe: true },
          null,
          true,
        );
        if (reason) await assert.rejects(send, reason);
        else assert.equal((await send).status, "published");
        assert.equal(
          await page.evaluate(() => window.sent),
          ["error", "success"].includes(mode) ? 1 : 0,
        );
      });
    }
  },
);
