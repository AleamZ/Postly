import { storeImage, requireThat } from "./db.js";
async function openai(endpoint, data) {
  requireThat(process.env.OPENAI_API_KEY, "Chưa có OPENAI_API_KEY.");
  const res = await fetch("https://api.openai.com/v1/" + endpoint, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.OPENAI_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(180000),
  });
  requireThat(
    res.ok,
    "OpenAI trả mã " + res.status + ". Kiểm tra khóa, hạn mức và model.",
  );
  return res.json();
}
export async function generateImage(prompt, demo) {
  const result = await openai("images/generations", {
    model: process.env.OPENAI_IMAGE_MODEL || "gpt-image-2",
    prompt,
    size: "1024x1024",
    n: 1,
  });
  return storeImage(result.data[0].b64_json, demo);
}
export async function generate(prompt, image, demo) {
  const result = await openai("chat/completions", {
    model: process.env.OPENAI_TEXT_MODEL || "gpt-4.1-mini",
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          "Bạn là biên tập viên mạng xã hội. Trả về JSON có hai chuỗi text (chỉ nội dung bài đăng) và imagePrompt (mô tả ảnh). Không tự đặt giá và khuyến mãi.",
      },
      { role: "user", content: prompt },
    ],
  });
  const content = JSON.parse(result.choices[0].message.content);
  requireThat(
    typeof content.text === "string" && typeof content.imagePrompt === "string",
    "AI trả về nội dung không hợp lệ.",
  );
  return {
    text: content.text,
    imagePrompt: content.imagePrompt,
    image: image ? await generateImage(content.imagePrompt, demo) : "",
  };
}
