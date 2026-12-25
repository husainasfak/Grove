import { accessible } from "@/lib/access";
import { db } from "@/lib/db";
import { api, requireUser } from "@/lib/session";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Every word must appear (any order, substring, case-insensitive). Ranked by how often + whether the title matches; snippet centred on the first hit. */
export const GET = api(async (req: Request) => {
  const u = await requireUser();
  const words = [...new Set((new URL(req.url).searchParams.get("q") ?? "").toLowerCase().split(/\s+/).filter(Boolean))].slice(0, 6);
  if (!words.length) return [];
  const all = await accessible(u.id);
  const res = words.map((w) => new RegExp(esc(w), "i"));
  // ponytail: scans every accessible note's text; add a Mongo text/Atlas Search index if workspaces get big
  const rows = await db().ydocs.find({ _id: { $in: [...all.keys()] }, $and: res.map((re) => ({ text: re })) }, { projection: { text: 1 } }).limit(200).toArray();
  return rows.map((r) => {
    const t = r.text.toLowerCase();
    const title = (all.get(r._id)?.name ?? "").toLowerCase();
    const score = words.reduce((s, w) => s + t.split(w).length - 1 + (title.includes(w) ? 20 : 0), 0);
    const i = Math.max(0, t.indexOf(words[0]));
    return { id: r._id, score, snippet: (i > 30 ? "…" : "") + r.text.slice(Math.max(0, i - 30), i + 110).trim() };
  }).sort((a, b) => b.score - a.score).slice(0, 30).map(({ id, snippet }) => ({ id, snippet }));
});
