/** Ask: answer questions about one page. */
import { fail } from "@/lib/session";
import { stream } from "./client";
import { askSystem } from "./prompts";
import type { Turn } from "./types";

export function answer(text: string, history: unknown) {
  const turns = (Array.isArray(history) ? history : []).slice(-7)
    .filter((t): t is Turn => (t?.role === "user" || t?.role === "assistant") && typeof t.content === "string" && !!t.content.trim())
    .map((t) => ({ role: t.role, content: t.content.slice(0, 4000) }));
  if (turns.at(-1)?.role !== "user") throw fail("Type a question");
  return stream([{ role: "system", content: askSystem(text) }, ...turns]);
}
