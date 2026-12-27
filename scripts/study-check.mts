// Checks the pure study logic: `pnpm tsx scripts/study-check.mts`
import assert from "node:assert/strict";
import { items, sheet, verdict } from "../src/lib/study/parse";
import { next } from "../src/lib/study/schedule";

const now = new Date("2026-01-01T00:00:00Z");
const days = (d: Date | null) => d && (+d - +now) / 86_400_000;
const later = (c: { due: Date | null }) => new Date(+c.due!);

const fresh = { stage: 0, due: null };
assert.equal(next(fresh, true, now).due, null, "right first time never enters revision");
const a = next(fresh, false, now);
assert.equal(days(a.due), 1);
assert.deepEqual(next(a, true, now), a, "answering early doesn't advance");
const b = next(a, true, later(a));
assert.equal(days(b.due), 4); // 1 + 3
const c = next(b, true, later(b));
assert.equal(days(c.due), 11); // 1 + 3 + 7
assert.equal(next(c, true, later(c)).due, null, "done after the third review");
assert.equal(next(c, false, later(c)).stage, 0, "a miss starts over");

const raw = '```json\n{"items":[{"question":"q","choices":["a","b"],"answer":"a"},{"question":"q","choices":["a","b"],"answer":"z"},{"question":""}]}\n```';
assert.equal(items(raw, "mcq").length, 1, "answer must be one of the choices");
assert.equal(items("sorry, no", "short").length, 0);
assert.equal(verdict('{"correct":"yes"}'), null);
assert.equal(verdict('ok {"correct":false,"feedback":"f"}')?.correct, false);
assert.equal(sheet("  "), null);
assert.equal(sheet("```markdown\n# T\n- a\n```")?.notes, "# T\n- a");
assert.equal(sheet("# T\n```js\nx\n```")?.notes, "# T\n```js\nx\n```", "inner code blocks stay");
console.log("✓ study logic");
