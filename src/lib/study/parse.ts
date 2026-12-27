/** Model output is untrusted: pull the JSON out and keep only well-formed fields. Pure, no I/O. */
import type { CardType, Sheet } from "./types";

export function json(raw: string): Record<string, unknown> {
  try {
    const v = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1));
    return v && typeof v === "object" ? v : {};
  } catch { return {}; }
}

const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []); // eslint-disable-line @typescript-eslint/no-explicit-any

export function items(raw: string, type: CardType) {
  return list(json(raw).items).flatMap((i) => {
    const question = str(i?.question), answer = str(i?.answer);
    if (!question || !answer) return [];
    if (type !== "mcq") return [{ question, answer }];
    const choices = [...new Set(list(i.choices).map((c) => str(c)).filter(Boolean))];
    return choices.length > 1 && choices.includes(answer) ? [{ question, answer, choices }] : [];
  });
}

export function verdict(raw: string) {
  const v = json(raw);
  return typeof v.correct === "boolean" ? { correct: v.correct, feedback: str(v.feedback) } : null;
}

/** Revision notes are Markdown; some models wrap the whole reply in a code fence. */
export function sheet(raw: string): Sheet | null {
  const notes = raw.trim().replace(/^```(?:markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i, "$1").trim();
  return notes ? { notes } : null;
}
