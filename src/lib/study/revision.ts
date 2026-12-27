/** Revision: a saved summary sheet, plus the missed questions that are due. */
import { createHash } from "crypto";
import { fail } from "@/lib/session";
import { db } from "@/lib/db";
import { complete, model } from "./client";
import * as parse from "./parse";
import { publicCard } from "./practice";
import { revisionSystem, revisionUser } from "./prompts";
import { store } from "./store";
import type { Revision, Sheet } from "./types";

const hashOf = (text: string) => createHash("sha256").update(`${model()}\n${text}`).digest("hex");

/** Reads only: opening the tab never costs an AI call. */
export async function load(userId: string, nodeId: string): Promise<Revision> {
  const { cards, summaries } = store();
  const [saved, page, due] = await Promise.all([
    summaries.findOne({ _id: nodeId }),
    db().ydocs.findOne({ _id: nodeId }, { projection: { text: 1 } }),
    cards.find({ userId, nodeId, due: { $lte: new Date() } }).sort({ due: 1 }).limit(20).toArray(),
  ]);
  return { sheet: saved?.sheet.notes ? saved.sheet : null, stale: !!saved && saved.hash !== hashOf(page?.text ?? ""), due: due.map(publicCard) };
}

/** Reuses the saved sheet while the page is unchanged, unless asked to generate `again`. */
export async function build(nodeId: string, text: string, again: boolean, beforeAi: () => Promise<void>): Promise<Sheet> {
  const { summaries } = store();
  const hash = hashOf(text);
  const saved = await summaries.findOne({ _id: nodeId });
  if (!again && saved?.hash === hash && saved.sheet.notes) return saved.sheet;
  await beforeAi();
  const sheet = parse.sheet(await complete([{ role: "system", content: revisionSystem(text) }, { role: "user", content: revisionUser }], 300_000)); // full notes take minutes on long pages
  if (!sheet) throw fail("The AI didn't return usable notes. Try again.", 502);
  await summaries.updateOne({ _id: nodeId }, { $set: { hash, sheet } }, { upsert: true });
  return sheet;
}
