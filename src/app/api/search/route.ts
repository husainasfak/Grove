import { accessible } from "@/lib/access";
import { db } from "@/lib/db";
import { api, requireUser } from "@/lib/session";

export const GET = api(async (req: Request) => {
  const u = await requireUser();
  const q = new URL(req.url).searchParams.get("q")?.trim();
  if (!q) return [];
  const all = await accessible(u.id);
  const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const hits = await db().ydocs.find({ _id: { $in: [...all.keys()] }, text: re }, { projection: { text: 1 } }).limit(20).toArray();
  return hits.map((h) => {
    const i = h.text.search(re);
    return { id: h._id, snippet: h.text.slice(Math.max(0, i - 30), i + 90).trim() };
  });
});
