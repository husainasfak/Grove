/** Active learning: generate questions, then grade the answers. */
import { fail } from "@/lib/session";
import { complete } from "./client";
import * as parse from "./parse";
import { gradeSystem, gradeUser, practiceSystem, practiceUser } from "./prompts";
import { next } from "./schedule";
import { store, type Card } from "./store";
import type { CardType, Graded, Question } from "./types";

export const publicCard = (c: Card): Question => ({ id: c._id, type: c.type, question: c.question, choices: c.choices });

/** The saved questions, with how they were answered. No AI call. */
export async function saved(userId: string, nodeId: string): Promise<Question[]> {
  const cards = await store().cards.find({ userId, nodeId, current: true }).sort({ createdAt: 1 }).toArray();
  return cards.map((c) => ({ ...publicCard(c), result: c.result }));
}

const shuffle = <T>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);

export async function generate(userId: string, nodeId: string, text: string, type: CardType, count: number) {
  const raw = await complete([{ role: "system", content: practiceSystem(text) }, { role: "user", content: practiceUser(type, count) }]);
  const cards: Card[] = parse.items(raw, type).slice(0, count).map((i) => ({
    ...i, ...("choices" in i ? { choices: shuffle(i.choices as string[]) } : {}),
    _id: crypto.randomUUID(), userId, nodeId, type, stage: 0, due: null, current: true, createdAt: new Date(),
  }));
  if (!cards.length) throw fail("The AI didn't return usable questions. Try again.", 502);
  const { cards: db } = store();
  // replace the previous set of this type; missed questions stay for revision
  await db.deleteMany({ userId, nodeId, type, due: null });
  await db.updateMany({ userId, nodeId, type }, { $set: { current: false } });
  await db.insertMany(cards);
  return cards.map(publicCard);
}

export async function card(userId: string, nodeId: string, id: unknown) {
  const c = typeof id === "string" ? await store().cards.findOne({ _id: id, userId, nodeId }) : null;
  if (!c) throw fail("Question not found", 404);
  return c;
}

async function record(c: Card, result: Graded) {
  await store().cards.updateOne({ _id: c._id }, { $set: { ...next(c, result.correct), result } });
  return result;
}

/** Flashcards are marked by the student themself. */
export async function selfMark(c: Card, correct: boolean): Promise<Graded> {
  return record(c, { correct, feedback: "", answer: c.answer });
}

export async function grade(c: Card, answer: string, beforeAi: () => Promise<void>): Promise<Graded> {
  if (!answer) throw fail("Type an answer");
  let result: { correct: boolean; feedback: string } | null;
  if (c.type === "mcq") result = { correct: answer === c.answer, feedback: "" };
  else {
    await beforeAi();
    result = parse.verdict(await complete([{ role: "system", content: gradeSystem }, { role: "user", content: gradeUser(c.question, c.answer, answer) }]));
  }
  if (!result) throw fail("Couldn't grade that. Try again.", 502);
  return record(c, { ...result, answer: c.answer });
}
