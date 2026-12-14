# Postly

Web quản lý nội dung mạng xã hội cho một người trên máy cá nhân. Giao diện React, máy chủ Express, SQLite và dịch vụ MCP qua stdio. Dùng Node.js 22.22 trở lên với npm.

## Mở web

Trên Windows, nhấp đúp **Postly.cmd** trong thư mục dự án đã cài đặt. Tệp này mở trình duyệt và khởi động máy chủ nếu cần. Giữ cửa sổ máy chủ mở để lịch đăng hoạt động. Nếu máy chưa cài thư viện, chạy lệnh bên dưới trước.

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở [Postly trên máy này](http://127.0.0.1:4173). Lệnh dev build giao diện rồi chạy máy chủ. Khi sửa giao diện, chạy lại `npm.cmd run build` và tải lại trang. Với bản đã build, dùng `npm.cmd start`.

- **Mộc Coffee** là không gian mẫu. Bài mẫu chỉ đổi trạng thái trong SQLite. Chọn tên không gian ở góc trên bên trái hoặc **Thêm kênh** để chuyển sang không gian cá nhân.
- Mở [Kênh kết nối](http://127.0.0.1:4173/?channels=1), chọn nền tảng và đăng nhập. Chọn **Kiểm tra** để xác minh lại kênh.
- Chọn **Đăng nhập lại** để gia hạn quyền và giữ lịch. Với kênh cũ dùng token, hãy kiểm tra thông tin tài khoản trước, đặc biệt với Zalo OA. Webhook cũ vẫn được xử lý riêng.
- Chọn **Tạo bài viết**, chọn kênh, nhập nội dung và thêm một ảnh nếu cần. Có thể lưu nháp khi chưa có kênh. Khi đăng thật, web yêu cầu xác nhận.
- Tất cả thời gian dùng GMT+7. Bộ chạy lịch kiểm tra mỗi 5 giây. Máy phải thức và máy chủ phải chạy. Bài quá hạn sẽ được gửi sau khi khởi động lại. Bài đang gửi nếu bị gián đoạn sẽ được đánh dấu lỗi để người dùng kiểm tra, tránh tự gửi trùng.
- Mở bài để xem kết quả từng kênh. Khi một phần bị lỗi, kiểm tra trên mạng xã hội trước, sau đó nhân bản và chỉ chọn kênh cần gửi lại. Xóa trong Postly không gỡ bài trên mạng xã hội.

## Kết nối kênh

### Chọn trình duyệt khi đăng nhập

Trên [Kênh kết nối](http://127.0.0.1:4173/?channels=1), chọn mạng xã hội và chọn **Trình duyệt**. Bấm **Liên kết đăng nhập** hoặc nút đăng nhập để Postly mở hồ sơ riêng trong trình duyệt đã chọn. Trình duyệt có thể khác trình duyệt bạn đang dùng để mở Postly. Nút sao chép chỉ sao chép địa chỉ chính thức của mạng xã hội. Nếu tự dán địa chỉ vào cửa sổ bên ngoài, Postly không thể nhận phiên đó.

Tùy chọn này áp dụng cho bốn kênh cá nhân, Facebook Page và Zalo OA qua trình duyệt. Postly tìm trình duyệt khi khởi động. Nếu vừa cài thêm, hãy khởi động lại máy chủ. Sau khi xác nhận, Postly ghi nhớ trình duyệt theo kênh cho lần kiểm tra, mở trình soạn và đăng theo lịch tiếp theo.

Muốn chuyển một kênh đã lưu, chọn trình duyệt khác trong thẻ của kênh rồi bấm **Đăng nhập lại**. Đăng nhập đúng tài khoản. Sau khi bạn xác nhận, Postly thay hồ sơ riêng cũ bằng hồ sơ mới và giữ nguyên lịch đăng. Nếu hủy trước khi xác nhận, hồ sơ cũ vẫn được giữ.

### Tài khoản cá nhân (thử nghiệm)

Mở [Kênh kết nối](http://127.0.0.1:4173/?channels=1) → **Cá nhân**, chọn Facebook, Zalo, Instagram hoặc TikTok rồi bấm **Đăng nhập**. Đăng nhập trực tiếp trong cửa sổ riêng. Không cần tạo ứng dụng hay nhập mã truy cập. Mỗi kênh lưu phiên trong một hồ sơ riêng trên máy chạy Postly.

1. Với Facebook, Instagram và TikTok, mở trang cá nhân của bạn có nút sửa hồ sơ. Với Zalo, quét mã QR và bấm ảnh đại diện ở góc trái Zalo Web. Postly nhận diện Zalo dựa trên tên hiển thị, không phân biệt được các tài khoản Zalo trùng tên.
2. Giữ cửa sổ đó mở và chọn **Tôi đã đăng nhập** trong Postly. Kiểm tra đúng tài khoản rồi bấm **Xác nhận kết nối**. Chọn **Kiểm tra** để xác minh lại khi cần.
3. Tạo bài, chọn kênh, nhập nội dung và chọn ảnh trong thư viện hoặc tải ảnh lên. Bấm **Chuẩn bị ngay** hoặc **Lên lịch**. Các kênh cá nhân mặc định đợi bạn duyệt. Đến giờ, mở mục **bài cần hoàn tất** trong Postly để thao tác trên từng kênh.

Nếu Facebook không hiện tên đầy đủ, Postly kiểm tra nút chỉnh sửa hồ sơ và hiển thị `@tên_người_dùng` hoặc `ID` từ địa chỉ trang cá nhân. Đối chiếu với đường dẫn trong cửa sổ đăng nhập trước khi xác nhận. Khi tự đăng, nếu không đối chiếu được tác giả trong trình soạn, bài chuyển sang **Cần hoàn tất** để bạn kiểm tra.

Nếu cửa sổ đóng trước khi lưu, bấm **Mở lại phiên** trong khoảng 15 phút. Với Opera GX, khi trình duyệt khôi phục nhiều tab, hãy chọn tab hồ sơ bạn muốn xác nhận rồi bấm **Tôi đã đăng nhập**. Nếu đã mở lại đúng hồ sơ nhưng trang vẫn chưa cập nhật, tải lại Postly.

| Tài khoản | Cách đăng |
| --- | --- |
| Facebook cá nhân | Chữ và tối đa một ảnh. Khi chọn riêng một hồ sơ, bạn có thể bật **Chỉ mình tôi** cho từng bài. Với bài chỉ có chữ và bật tự đăng, Postly dùng giao diện web di động tiếng Việt trong phiên trình duyệt đã kết nối, kiểm tra lại đối tượng sau khi nhập và đọc lại bài trên hồ sơ sau khi gửi. Bài có ảnh và cửa sổ duyệt thủ công dùng trình soạn máy tính. Postly giữ nguyên đối tượng mặc định. |
| Instagram cá nhân | Một ảnh và chú thích tối đa 2.200 ký tự. Kiểm tra khung ảnh trước khi chia sẻ. |
| Zalo cá nhân | Sao chép nội dung và tải ảnh. Chuyển sang điện thoại, mở [Nhật ký Zalo](https://help.zalo.me/huong-dan/chuyen-muc/nhat-ky/them-va-chinh-sua-dong-thoi-gian-tren-trang-ca-nhan-tren-zalo-cua-ban/) để đăng. Postly không gửi tin nhắn. |
| TikTok cá nhân | Mở TikTok Studio để tự tải nội dung phù hợp hoặc đăng ảnh bằng ứng dụng TikTok. Postly không tự tải video. |

Với Facebook và Instagram cá nhân, bạn có thể bật **Tự đăng bài này** trong từng bài. Kiểm tra trước đối tượng xem mặc định và cài đặt chia sẻ chéo của tài khoản. Để máy thức và máy chủ hoạt động. Nếu phiên hết hạn, giao diện thay đổi hoặc kết quả chưa rõ, Postly yêu cầu bạn kiểm tra. Xem trang cá nhân trước khi thử lại để tránh đăng trùng. Tính năng này đã kiểm thử trên các giao diện mô phỏng.

Sau khi tự đăng, chọn **Tôi đã đăng** cho từng kênh để ghi nhận kết quả. Thao tác này chỉ cập nhật Postly. Đóng cửa sổ trình soạn khi xong để giải phóng hồ sơ cho lần dùng tiếp theo. Các kênh Trang, OA, OAuth và Telegram nằm trong **Trang và kênh khác**.

### Facebook Page và Zalo OA qua trình duyệt (thử nghiệm)

Postly dùng Playwright điều khiển Chromium, Chrome hoặc Edge trên máy chạy máy chủ. Mỗi kênh có một hồ sơ trình duyệt riêng trong `.data/browser-profiles`. Bạn không cần đăng ký ứng dụng, nhập khóa hoặc sao chép cookie.

1. Trong **Kênh kết nối → Trang và kênh khác**, chọn **Facebook Page → Mở Meta Business Suite** hoặc **Zalo OA → Mở Zalo OA Manager**.
2. Đăng nhập trực tiếp tại nền tảng trong cửa sổ mới, hoàn thành xác minh nếu được yêu cầu. Chọn đúng Trang và mở Trang chủ Meta Business Suite. Với OA, mở **Nội dung → Danh sách bài viết**.
3. Giữ cửa sổ đó mở. Trong vòng 15 phút, quay lại Postly và chọn **Tôi đã đăng nhập**. Kiểm tra tên kênh và mã nếu có, sửa tên cho đúng với tên trên trang quản lý rồi chọn **Xác nhận kết nối**. Khi Zalo không hiển thị mã OA, Postly kiểm tra theo tên hiển thị. Nếu bạn quản lý nhiều OA trùng tên, hãy dùng OAuth.
4. Chọn **Kiểm tra** để thử mở lại phiên. Khi phiên hết hạn, dùng **Đăng nhập lại** trên kênh đã lưu để giữ lịch. **Gỡ kênh** sẽ xóa hồ sơ riêng trên máy. Hãy bảo vệ thư mục này như phiên đăng nhập của bạn.
5. Dùng **Tạo bài viết** để soạn nội dung, thêm một ảnh từ thư viện hoặc máy tính và chọn đăng ngay hoặc hẹn giờ. Facebook hỗ trợ bài chỉ có chữ, chỉ chọn một Trang đích trong mục Đăng lên. Zalo OA cần ảnh bìa. Dòng đầu làm tiêu đề tối đa 150 ký tự, toàn bộ văn bản làm nội dung. Ảnh bìa được đặt trong khung 16:9, có thể có viền trắng.

Postly mở hồ sơ ở chế độ nền khi đến giờ. Giữ máy thức, kết nối mạng và máy chủ hoạt động. Nếu nền tảng yêu cầu xác minh, thay đổi giao diện hoặc không xác nhận đăng thành công, xem chi tiết lỗi trong bài và kiểm tra trên kênh trước khi thử lại. Chỉ dùng khi bạn có quyền quản lý và nền tảng cho phép. Hạn mức và phí của nền tảng vẫn áp dụng.

Để kiểm thử riêng, chạy `npm.cmd run build` rồi `node check-browser.mjs`. Bài kiểm thử dùng hồ sơ và cơ sở dữ liệu tạm, mô phỏng bốn tài khoản cá nhân và hai trang quản lý cùng thao tác xuất bản trong trình duyệt.

### Kết nối qua API

Với Facebook và Zalo OA, mở **Kết nối bằng ứng dụng OAuth riêng** để dùng API. Chọn **Thiết lập** trên kênh cần dùng rồi **Lưu và đăng nhập** để chuyển thẳng đến trang cấp quyền. Lần sau, chọn **Đăng nhập bằng…** để thêm kênh khác cùng ứng dụng. Nếu chỉ muốn lưu thông tin trước, dùng **Cấu hình OAuth** theo hướng dẫn bên dưới.

### Thiết lập OAuth lần đầu

1. Mở **Kênh kết nối → chọn nền tảng → Cấu hình OAuth**. Dùng liên kết đến cổng nhà phát triển để tạo hoặc chọn ứng dụng của bạn. Thêm đúng sản phẩm và quyền ghi trên màn hình. Khi ứng dụng ở chế độ thử nghiệm, tài khoản đăng nhập có thể cần được thêm làm quản trị viên hoặc người thử nghiệm.
2. Đăng ký chính xác URL chuyển hướng hiển thị trong Postly, kể cả cổng và đường dẫn. Dùng cùng máy và cùng trình duyệt cho cả lượt đăng nhập. Không đổi giữa `localhost` và `127.0.0.1`. Mỗi lượt có hiệu lực 10 phút. Bắt đầu lượt mới trong cùng trình duyệt sẽ hủy lượt trước.
3. Nếu nền tảng yêu cầu HTTPS, chọn **Dùng địa chỉ HTTPS riêng**. Tải trang chuyển tiếp riêng của nền tảng, đặt tệp HTML đó ở tên miền HTTPS bạn kiểm soát và đăng ký URL của tệp ở cả hai nơi. Tệp chỉ chuyển mã cấp quyền tạm thời và trạng thái về đúng máy cục bộ trong trình duyệt. Dùng nơi lưu trữ tĩnh không chèn script, không ghi chuỗi truy vấn vào nhật ký. Không đưa máy chủ Postly hoặc thư mục dự án lên Internet. TikTok Login Kit cho web yêu cầu URL chuyển hướng HTTPS.
4. Nhập App ID và App Secret của ứng dụng một lần trên máy của bạn rồi lưu. Nếu dùng Facebook Login for Business, điền thêm Configuration ID của cấu hình cấp token người dùng có quyền cần thiết. Có thể sử dụng các biến trong `.env.example` thay thế. Cấu hình đã lưu từ giao diện được ưu tiên hơn biến môi trường OAuth.
5. Chọn **Đăng nhập bằng…**. Sau khi cấp quyền tại nền tảng, kiểm tra tên và ID, chọn kênh rồi xác nhận. Nếu hủy, Postly không thêm kênh. Khi gỡ kênh, hãy thu hồi quyền ở nền tảng nếu bạn muốn ngắt hoàn toàn quyền truy cập của ứng dụng.

Postly giữ mã truy cập phía máy chủ và gia hạn khi kiểm tra hoặc đăng bài với những nền tảng hỗ trợ. Nếu quyền đã bị thu hồi hoặc hết hạn gia hạn, đăng nhập lại. Nên kiểm tra kết nối trước chiến dịch dài ngày.

| Kênh | Cách kết nối | Nội dung |
| --- | --- | --- |
| [Facebook Page](https://developers.facebook.com/docs/graph-api/reference/page/feed/) | Facebook Login, chọn một hoặc nhiều Trang | Chữ hoặc ảnh có chú thích |
| [Instagram chuyên nghiệp](https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api) | Instagram Login hoặc chọn tài khoản liên kết qua Facebook | Ảnh JPEG từ URL HTTPS công khai và chú thích |
| [Zalo OA](https://stc-developers.zdn.vn/docs/v2/official-account/bat-dau/xac-thuc-va-uy-quyen-cho-ung-dung-new) | Zalo OAuth v4, cấp quyền quản lý thông tin OA và bài viết | URL ảnh bìa HTTPS công khai tối đa 1 MB. Dòng đầu là tiêu đề và tên kênh là tác giả |
| [TikTok](https://developers.tiktok.com/docs/en/content-posting-api-reference-photo-post) | [Login Kit](https://developers.tiktok.com/docs/en/login-kit-web) và quyền video.upload | Chuyển ảnh từ URL thuộc tên miền đã xác minh đến hộp thư. Người dùng mở thông báo và hoàn tất trong TikTok |
| [Threads](https://developers.facebook.com/docs/threads/posts) | Threads OAuth | Chữ hoặc ảnh HTTPS và chú thích |
| [LinkedIn](https://learn.microsoft.com/linkedin/consumer/integrations/self-serve/share-on-linkedin) | Đăng nhập LinkedIn, Share on LinkedIn | Bài công khai trên trang cá nhân, hỗ trợ ảnh trong thư viện |
| [X](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code) | OAuth 2.0 loại ứng dụng web | Chữ hoặc ảnh trong thư viện. Cần quyền và hạn mức API |
| [YouTube](https://developers.google.com/youtube/data/reference/rest/v3/posts/insert) | Google OAuth, YouTube Data API | Chữ và ảnh thư viện, bài cộng đồng công khai. API Posts giới hạn ở dự án thử nghiệm được Google phê duyệt |
| [Telegram](https://core.telegram.org/bots/api) | Cấu hình bot một lần, thêm bot làm quản trị viên có quyền đăng. Nhập @channel hoặc Chat ID cho từng kênh | Chữ hoặc ảnh có chú thích |
| Webhook | Máy chủ HTTPS riêng, ẩn mặc định | Để hiện tùy chọn thêm webhook, đặt `VITE_SHOW_WEBHOOK=1` trong `.env` rồi chạy `npm.cmd run build`. Các kênh đã lưu vẫn hoạt động. |

Chỉ dùng webhook mà bạn tin cậy. Postly chuyển POST JSON gồm các trường `postId`, `channelId`, `platform`, `account`, `text`, `image` và `scheduledAt`. Ảnh là URL, chuỗi data URL JPEG hoặc chuỗi rỗng. Header `Idempotency-Key` gắn với bài và kênh. Cần tự cấu hình luồng đăng bài tương ứng ở phía nhận. Với Zalo OA và webhook, trạng thái **Đã chuyển** nghĩa là nền tảng đã tiếp nhận yêu cầu, cần xác minh kết quả cuối trên nền tảng. Phiên bản này chưa xử lý video.

## AI và MCP

### Lên kế hoạch nhiều bài

Trong **AI Studio → Chiến dịch MCP**, điền mục tiêu, giọng văn, ngày giờ đầu tiên, số bài (1–14), khoảng cách và kênh đề xuất. Chọn **Lưu yêu cầu cho AI**. Web lưu yêu cầu trong không gian cá nhân, chưa gửi nội dung ra ngoài.

Sau khi kết nối MCP, chọn **Sao chép lệnh cho AI** và dán vào ứng dụng AI. Cũng có thể chạy prompt `marketing_campaign` để xử lý yêu cầu mới nhất. Ứng dụng AI gọi `list_briefs` để đọc yêu cầu và `complete_brief` để trả về đủ các bài theo thứ tự. Mỗi bài có nội dung và prompt ảnh riêng. Ảnh chỉ được đính kèm khi AI cung cấp ID thư viện hoặc URL hợp lệ. Yêu cầu không chạy ngầm khi chưa có ứng dụng AI xử lý.

Khi hoàn thành, mở từng bài ngay trong chiến dịch để duyệt và chọn **Lên lịch**. Nếu AI gửi thiếu hoặc có bài lỗi, web không lưu cả loạt. Gửi lại cùng mã yêu cầu đã hoàn thành sẽ trả về các ID cũ. Xóa yêu cầu không xóa các bài đã tạo.

### Kết nối ứng dụng AI

1. Mở [Tích hợp MCP](http://127.0.0.1:4173/?mcp=1) → **Sao chép prompt kết nối**. Dán vào ứng dụng AI hỗ trợ MCP qua stdio trên máy này. Prompt chứa đường dẫn Node.js và `mcp.js` do Postly lấy từ máy đang chạy. AI cần quyền sửa cấu hình để tự thiết lập.
2. Nếu ứng dụng yêu cầu bạn tự thêm máy chủ, mở **Cấu hình JSON** và sao chép mục `postly` vào danh sách máy chủ hiện có. Giữ nguyên các mục khác. Nếu ứng dụng dùng định dạng khác, dùng cùng `command` và `args`.
3. Tải lại ứng dụng AI nếu cần. Chọn **Kiểm tra → Sao chép prompt kiểm tra** rồi dán vào AI. Công cụ `connection_status` trả về `server`, `status` và `channelCount`. Kết quả `status = ok` xác nhận AI gọi được Postly, kể cả khi chưa có kênh thật.
4. Thử yêu cầu “Viết 3 bài giới thiệu sản phẩm mới bằng tiếng Việt. Mỗi bài gồm lời kêu gọi hành động và prompt hình ảnh riêng. Dùng create_draft lưu vào Postly để tôi duyệt.”
5. Chọn không gian cá nhân → **Bài viết** để xem bản nháp. Web cập nhật mỗi 5 giây. MCP không có quyền lên lịch hoặc xuất bản. Chỉ kết nối ứng dụng tin cậy vì ứng dụng có thể đọc bài và tên kênh thật.

MCP có prompt `marketing_post` và các công cụ `list_channels`, `list_posts`, `list_images`, `save_image`, `create_draft`. AI có thể dùng chính khả năng viết và tạo ảnh của nó, đưa ảnh dạng base64 vào `save_image`, rồi dùng ID ảnh trong `create_draft`. Có thể dùng URL HTTPS công khai thay cho ID. Mẫu thời gian theo giờ Việt Nam là `2027-01-18T09:30`.

Để dùng **AI Studio** trực tiếp, sao chép `.env.example` thành `.env`, điền `OPENAI_API_KEY` rồi khởi động lại web. Tùy chỉnh model theo quyền truy cập. Gọi API có thể phát sinh phí. Tạo ảnh trực tiếp qua MCP cần đặt thêm `MCP_ALLOW_IMAGE_GENERATION=1` và khởi động lại MCP. API ảnh mặc định tắt trong MCP.

## Vận hành

Máy chủ chỉ nghe trên 127.0.0.1 và chưa có đăng nhập. Không mở cổng ra Internet. Giữ riêng `.env` và thư mục `.data`. SQLite lưu nội dung, ảnh và cấu hình. Token kênh dùng AES-256-GCM, khóa được lưu trên cùng máy trong `.data/key`. Sao lưu cả thư mục khi máy chủ đã dừng.

Chạy `npm.cmd test` để kiểm tra SQLite, mô phỏng gửi đa kênh và bắt tay MCP với cơ sở dữ liệu tạm. Với web đang chạy, chạy `node check-ui.mjs` để thử trên Chromium. Có thể đặt biến `CHROME_PATH` đến tệp chạy Chromium. Kiểm thử trình duyệt tạo và xóa một bài trong không gian mẫu.
