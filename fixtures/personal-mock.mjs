// Fake, local-only profile pages. Fail unless each browser profile persists on its own.
const paths = {
  "www.facebook.com": "/lan.test",
  "www.instagram.com": "/lan_ig/",
  "chat.zalo.me": "/",
  "www.tiktok.com": "/@lan_tt",
};
export function personalFixture(url, headless, mode) {
  if (!Object.hasOwn(paths, url.hostname)) return null;
  const path = paths[url.hostname];
  let html = "<button>Chỉnh sửa trang cá nhân</button>";
  const image =
    '<input type="file" accept="image/*" onchange="document.querySelector(\'img\').src=window.URL.createObjectURL(this.files[0])"><img width="90">';
  const box = '<div contenteditable="true" role="textbox"></div>';
  if (path === "/")
    html = '<div id="avatar-user" data-name="Lan Zalo">Tài khoản</div>';
  if (path === "/lan.test")
    html +=
      "<main><h1>Lan Facebook</h1><button onclick=\"document.querySelector('dialog').showModal()\">Bạn đang nghĩ gì?</button></main><dialog>Tạo bài viết<b>Lan Facebook</b>" +
      box +
      image +
      '<button id="submit">Đăng</button></dialog>';
  if (path === "/lan.test" && mode === "heading")
    html = html.replace(
      "<main><h1>Lan Facebook</h1>",
      '<header><div role="heading" aria-level="1">Lan Facebook</div></header><main>',
    );
  if (path === "/lan.test" && mode === "title")
    html = html.replace(
      "<main><h1>Lan Facebook</h1>",
      "<title>(2) Lan Facebook | Facebook</title><main><article><h1>Tên trong bài</h1></article>",
    );
  if (path === "/lan.test" && mode === "no-name")
    html = html.replace(
      "<h1>Lan Facebook</h1>",
      "<article><h1>Tên trong bài</h1></article>",
    );
  if (path === "/lan_ig/")
    html +=
      "<button onclick=\"document.querySelector('dialog').showModal()\">Tạo</button><dialog><b>lan_ig</b>" +
      image +
      "<button onclick=\"this.remove();document.querySelector('[contenteditable]').hidden=false\">Tiếp</button>" +
      box.replace("<div", "<div hidden") +
      '<button id="submit">Chia sẻ</button></dialog>';
  return (
    '<!doctype html><meta charset="utf-8">' +
    html +
    "<script>if((" +
    headless +
    '&&localStorage.getItem("fixture")!==location.host)||"' +
    mode +
    '"==="expired"){history.replaceState(null,"","/login");document.body.textContent="Đăng nhập"}else{localStorage.setItem("fixture",location.host);history.replaceState(null,"",' +
    JSON.stringify(mode === "mismatch" ? "/other" : path) +
    ');const send=document.querySelector("#submit");if(send)send.onclick=()=>{if(!document.querySelector("img").naturalWidth || !document.querySelector("[contenteditable]").innerText.includes("Ưu đãi"))return;document.body.innerHTML="<div>' +
    (path === "/lan.test" ? "Đã đăng bài viết" : "Đã chia sẻ bài viết") +
    '</div>"}}</script>'
  );
}
