export const personal = [
  "Facebook cá nhân",
  "Zalo cá nhân",
  "Instagram cá nhân",
  "TikTok cá nhân",
];
export const assisted = ["Zalo cá nhân", "TikTok cá nhân"];
export const supportsPersonalPost = (platform) =>
  personal.includes(platform) && !assisted.includes(platform);
export const platforms = [
  "Facebook",
  "Instagram",
  "TikTok",
  "Zalo OA",
  "Threads",
  "Telegram",
  "LinkedIn",
  "YouTube",
  "X",
  "Webhook",
];
export const direct = ["Facebook", "Instagram", "Zalo OA", "Telegram"];
export const statuses = {
  published: "Đã đăng",
  scheduled: "Đã lên lịch",
  draft: "Bản nháp",
  sending: "Đang gửi",
  manual: "Cần hoàn tất",
  accepted: "Đã chuyển",
  failed: "Có lỗi",
};
export const stamp = (t = Date.now()) =>
  new Date(t + 7 * 3600000).toISOString().slice(0, 16);
export const today = () => stamp().slice(0, 10);
export const addDays = (date, n) =>
  new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
export const monday = (date) =>
  addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
export const demoChannels = platforms.slice(0, 5).map((platform, i) => ({
  id: "sample-" + i,
  platform,
  name: "Mộc Coffee",
  demo: true,
}));
export const photos = Array.from(
  { length: 12 },
  (_, i) => "/sample/" + i + ".jpg",
);
export const demoPosts = () =>
  [
    [0, "08:00", [0, 1], 0, "Bắt đầu tuần mới cùng Mộc ☕"],
    [0, "17:30", [4], null, "Hôm nay bạn uống cà phê gì? 💭"],
    [1, "09:30", [1], 1, "Matcha Latte mới đã có mặt tại Mộc 🍃"],
    [1, "19:00", [2], 4, "Bí mật đằng sau một ly latte"],
    [2, "08:30", [3], null, "Ưu đãi giữa tuần: Giảm 20% cho đơn từ 2 ly 🎁"],
    [2, "14:00", [0, 1], 3, "Một góc bình yên giữa lòng phố"],
    [3, "10:00", [2], 7, "Một ngày cùng barista nhà Mộc", true],
    [3, "16:00", [4], null, "Team cà phê sữa hay cà phê đen?"],
    [4, "09:00", [0, 3], 5, "Trà đào cam sả mát lạnh 🍊"],
    [4, "18:30", [1], 2, "Mang hương vị Mộc về nhà", true],
    [5, "08:00", [1, 0], 6, "Combo cuối tuần cho hai người 🥐"],
    [6, "10:30", [4], null, "Chủ nhật chậm rãi, bạn chọn góc nào ở Mộc?", true],
    [6, "15:00", [0], 9, "Từ nông trại đến ly cà phê của bạn"],
  ].map(([day, hour, cs, image, text, draft], i) => {
    const time = addDays(monday(today()), day) + "T" + hour;
    return {
      id: "example-" + i,
      time,
      channels: cs.map((n) => demoChannels[n].id),
      image: photos[image] || "",
      text,
      status: draft ? "draft" : time <= stamp() ? "published" : "scheduled",
      demo: true,
    };
  });
