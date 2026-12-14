import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db, channels, save, draftSchema, requireThat } from "./db.js";
import { stamp, addDays } from "./shared.js";

db.exec(
  "CREATE TABLE IF NOT EXISTS briefs (id TEXT PRIMARY KEY, doc TEXT NOT NULL)",
);
export function briefs() {
  return db
    .prepare("SELECT doc FROM briefs ORDER BY rowid DESC")
    .all()
    .map((row) => JSON.parse(row.doc));
}
export function newBrief(input) {
  const { brief, tone, first, count, interval, targets } = z
    .object({
      brief: z.string().trim().min(1).max(3500),
      tone: z.string().trim().min(1).max(80),
      first: draftSchema.time.unwrap(),
      count: z.number().int().min(1).max(14),
      interval: z.number().int().min(1).max(30),
      targets: z.array(z.string().uuid()).max(30),
    })
    .parse(input);
  const chosen = channels(false).filter((c) => targets.includes(c.id));
  requireThat(
    chosen.length === targets.length,
    "Kênh đã thay đổi. Chọn lại kênh.",
  );
  const times = Array.from(
    { length: count },
    (_, i) => addDays(first.slice(0, 10), i * interval) + first.slice(10),
  );
  const doc = {
    id: randomUUID(),
    brief,
    tone,
    times,
    channels: chosen,
    created: stamp(),
    status: "pending",
  };
  db.prepare("INSERT INTO briefs VALUES(?,?)").run(doc.id, JSON.stringify(doc));
  return doc;
}
export function removeBrief(id) {
  db.prepare("DELETE FROM briefs WHERE id=?").run(z.string().uuid().parse(id));
}
export const batchSchema = {
  id: z.string().uuid(),
  items: z
    .array(
      z.object({
        text: draftSchema.text,
        imagePrompt: z.string().trim().min(1).max(5000),
        image: draftSchema.image,
      }),
    )
    .min(1)
    .max(14),
};
export function completeBrief(input) {
  const { id, items } = z.object(batchSchema).parse(input);
  db.exec("BEGIN IMMEDIATE");
  try {
    const doc = JSON.parse(
      db.prepare("SELECT doc FROM briefs WHERE id=?").get(id)?.doc || "null",
    );
    requireThat(doc, "Yêu cầu đã bị xóa.");
    if (doc.status === "pending") {
      requireThat(
        items.length === doc.times.length,
        "Gửi đủ " + doc.times.length + " bài theo thứ tự ngày đề xuất.",
      );
      const current = channels(false);
      const ids = doc.channels
        .filter((c) => current.some((a) => a.id === c.id))
        .map((c) => c.id);
      doc.posts = items.map(
        (item, i) => save({ ...item, channels: ids, time: doc.times[i] }).id,
      );
      doc.status = "done";
      doc.completed = stamp();
      db.prepare("UPDATE briefs SET doc=? WHERE id=?").run(
        JSON.stringify(doc),
        id,
      );
    }
    db.exec("COMMIT");
    return { id, posts: doc.posts };
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
