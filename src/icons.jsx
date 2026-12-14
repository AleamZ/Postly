import React from "react";
import { Send, Webhook } from "lucide-react";
export function Brand({ name, size = 20 }) {
  const title = name;
  name = name === "Zalo cá nhân" ? "Zalo OA" : name?.replace(/ cá nhân$/, "");
  return (
    <span
      className="brand"
      style={{ width: size, height: size, fontSize: size * 0.52 }}
      title={title}
    >
      {name === "Facebook" ? (
        <svg viewBox="0 0 24 24">
          <circle fill="#0866ff" cx="12" cy="12" r="12" />
          <path
            fill="white"
            d="M14 24v-9h3l.5-3.5H14V9c0-1 .4-1.9 2-1.9h1.7V4.2L15 4c-3 0-5 1.8-5 5v2.5H7V15h3v9Z"
          />
        </svg>
      ) : name === "Instagram" ? (
        <span className="inst">
          <svg viewBox="0 0 24 24" stroke="white" strokeWidth="2" fill="none">
            <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.2" cy="6.8" r=".5" />
          </svg>
        </span>
      ) : name === "Zalo OA" ? (
        <span className="zalo">Zalo</span>
      ) : name === "TikTok" ? (
        <svg viewBox="0 0 24 24">
          <rect width="24" height="24" rx="7" />
          <path
            id="note"
            d="M13 4h3q.7 4 4.5 4v3q-2.8 0-4.5-1.5v6a5.7 5.7 0 1 1-6-6v3a2.6 2.6 0 1 0 3 2.5Z"
            fill="white"
            style={{
              filter:
                "drop-shadow(-1px -1px #25f4ee) drop-shadow(1px 1px #fe2c55)",
            }}
          />
        </svg>
      ) : name === "Threads" ? (
        <svg viewBox="0 0 24 24">
          <rect width="24" height="24" rx="8" />
          <path
            d="M19 9C18 2 6 1 5 11S14 22 18 18C23 11 10 9 10 14S17 16 15 10Q14 6 9.5 9"
            fill="none"
            stroke="white"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </svg>
      ) : name === "LinkedIn" ? (
        <svg viewBox="0 0 24 24">
          <rect width="24" height="24" rx="4" fill="#0a66c2" />
          <path
            fill="white"
            d="M4 9h3v11H4zm5 0h3v1.6c1.2-2.7 8-3.1 8 3.1V20h-3v-5.7c0-3.7-4.5-3.5-4.5.1V20H9Z"
          />
          <circle cx="5.5" cy="5.5" r="1.8" fill="white" />
        </svg>
      ) : name === "YouTube" ? (
        <svg viewBox="0 0 24 24">
          <rect width="24" y="4" height="16" rx="5" fill="#f03" />
          <path d="m10 8 6 4-6 4Z" fill="white" />
        </svg>
      ) : name === "X" ? (
        <svg viewBox="0 0 24 24">
          <rect width="24" height="24" rx="6" />
          <path
            d="M5 5h4l10 14h-4ZM5 19l6-7m2-2 5-5"
            stroke="white"
            strokeWidth="1.4"
            fill="none"
          />
        </svg>
      ) : name === "Telegram" ? (
        <Send color="#199ede" />
      ) : name === "Webhook" ? (
        <Webhook />
      ) : (
        <b>{name?.slice(0, 2)}</b>
      )}
    </span>
  );
}
