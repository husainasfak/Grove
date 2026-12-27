/** Spaced repetition: a missed question comes back after 1, then 3, then 7 days. Pure, no I/O. */
const DAYS = [1, 3, 7];

/** `stage` is which gap the card is waiting on; `due` null means it is not (or no longer) in revision. */
export function next(card: { stage: number; due: Date | null }, correct: boolean, now = new Date()) {
  const stage = correct ? card.stage + 1 : 0;
  // a right answer on a card that was never missed stays out of revision
  if (correct && (!card.due || stage >= DAYS.length)) return { stage: 0, due: null };
  // answering early doesn't advance the schedule
  if (correct && card.due! > now) return { stage: card.stage, due: card.due };
  return { stage, due: new Date(now.getTime() + DAYS[stage] * 86_400_000) };
}
