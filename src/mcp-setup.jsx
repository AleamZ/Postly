import React, { useRef, useState } from "react";
import { ArrowRight, Check, Copy, Plug, ShieldCheck } from "lucide-react";
import "./mcp-setup.css";

const verify =
  "Hãy gọi công cụ connection_status của máy chủ MCP postly với tham số {} ngay trong ứng dụng này. Chỉ xác nhận thành công khi kết quả có server là postly và status là ok. Báo số kênh từ channelCount, kể cả khi bằng 0. Nếu không gọi được, nói rõ lỗi và bước tiếp theo. Không tạo bài, tạo ảnh hay đăng nội dung.";
function connectPrompt(json) {
  return [
    "Hãy kết nối ứng dụng AI này với Postly trên máy của tôi qua MCP (stdio).",
    "1. Nếu đã có máy chủ postly hoạt động, chuyển đến bước 3. Nếu chưa, kiểm tra đường dẫn Node.js và mcp.js trong cấu hình bên dưới.",
    "2. Thêm hoặc cập nhật riêng mục postly theo định dạng MCP của ứng dụng. Giữ nguyên các máy chủ và thiết lập khác. Nếu bạn không có quyền cấu hình hoặc tôi cần khởi động lại ứng dụng, hãy hướng dẫn tôi từng bước rồi dừng. Không đọc tệp .env hay yêu cầu token mạng xã hội.",
    "3. " + verify,
    "Cấu hình MCP trên máy này",
    json,
  ].join("\n\n");
}

export function McpSetup({ config, switchMode }) {
  const [tab, change] = useState("connect");
  const [feedback, setFeedback] = useState("");
  const field = useRef(null);
  const json = JSON.stringify(config, null, 2);
  const views = {
    connect: {
      label: "Prompt kết nối",
      value: connectPrompt(json),
      cta: "Sao chép prompt kết nối",
      help: "Dán prompt vào ứng dụng AI hỗ trợ MCP qua stdio trên máy này. AI có quyền sửa cấu hình có thể thiết lập kết nối cho bạn.",
      copied:
        "Đã sao chép. Dán vào cuộc trò chuyện với AI và làm theo hướng dẫn.",
    },
    check: {
      label: "Kiểm tra",
      value: verify,
      cta: "Sao chép prompt kiểm tra",
      help: "Sau khi thêm Postly hoặc khởi động lại ứng dụng AI, dán prompt này để xác minh kết nối.",
      copied: "Đã sao chép. Dán vào AI để kiểm tra kết nối.",
    },
    json: {
      label: "Cấu hình JSON",
      value: json,
      cta: "Sao chép cấu hình",
      help: "Nếu bạn tự cấu hình, thêm mục postly vào danh sách máy chủ MCP hiện có. Giữ nguyên các mục khác rồi tải lại ứng dụng AI.",
      copied: "Đã sao chép cấu hình JSON.",
    },
  };
  const view = views[tab];
  async function copy() {
    try {
      await navigator.clipboard.writeText(view.value);
      setFeedback("success");
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback("manual");
    }
  }
  return (
    <div className="stack mcpSetup">
      <div className="mcpChoices" role="group" aria-label="Hướng dẫn MCP">
        {Object.entries(views).map(([key, item]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            onClick={() => {
              change(key);
              setFeedback("");
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p>{view.help}</p>
      <div className="mcpSnippet">
        <div className="row spread">
          <b className="row">
            <Plug size={16} />
            Postly
          </b>
          <span>MCP · stdio</span>
        </div>
        <textarea
          key={tab}
          ref={field}
          className={tab === "json" ? "mcpJson" : ""}
          aria-label={view.label}
          readOnly
          spellCheck={false}
          value={view.value}
          rows={tab === "check" ? 5 : 9}
        />
      </div>
      <button className="primary" onClick={copy}>
        {feedback === "success" ? <Check /> : <Copy />}
        {view.cta}
      </button>
      {feedback && (
        <p className="mcpFeedback" role="status">
          {feedback === "success"
            ? view.copied
            : "Đã chọn nội dung. Nhấn Ctrl+C hoặc chọn Sao chép trên thiết bị của bạn."}
        </p>
      )}
      {tab === "check" ? (
        <div className="notice">
          Kết nối thành công khi AI nhận <b>status = ok</b> từ Postly. Số kênh
          bằng 0 nghĩa là bạn chưa thêm tài khoản thật.
        </div>
      ) : (
        <p className="mcpTip">
          <ShieldCheck size={17} />{" "}
          <span>
            Chỉ kết nối ứng dụng AI bạn tin cậy. AI có thể đọc kênh, bài viết và
            lưu bản nháp. Bạn duyệt và đặt lịch trên Postly.
          </span>
        </p>
      )}
      <details>
        <summary>Sau khi kết nối, yêu cầu AI viết bài thế nào?</summary>
        <p>
          Trong AI Studio, tạo Chiến dịch MCP rồi chọn{" "}
          <b>Sao chép lệnh cho AI</b>. Bạn cũng có thể dán yêu cầu sau vào AI đã
          kết nối.
        </p>
        <blockquote>
          “Hỏi tôi về sản phẩm và khách hàng mục tiêu. Sau khi tôi trả lời, viết
          3 bài tiếng Việt, mỗi bài có lời kêu gọi hành động và prompt ảnh
          riêng. Dùng create_draft của Postly để lưu từng bài. Chỉ tạo bản
          nháp.”
        </blockquote>
        <button className="border" onClick={() => switchMode(false, 1)}>
          Xem bài viết cá nhân
          <ArrowRight size={15} />
        </button>
      </details>
    </div>
  );
}
