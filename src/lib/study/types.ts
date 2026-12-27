/** Shapes shared by the server and the study panel. */
export const CARD_TYPES = ["mcq", "short", "flashcard", "explain"] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** A question as the browser sees it: no answer until it has been answered (`result`). */
export type Question = { id: string; type: CardType; question: string; choices?: string[]; result?: Graded };
export type Graded = { correct: boolean; feedback: string; answer: string };
export type Sheet = { notes: string }; // Markdown
export type Revision = { sheet: Sheet | null; stale: boolean; due: Question[] };
export type Turn = { role: "user" | "assistant"; content: string };
