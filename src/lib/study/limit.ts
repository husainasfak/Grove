/** Daily cap on model calls per user, so one account can't run up the bill. */
import { fail } from "@/lib/session";
import { store } from "./store";

const DAILY = 100;

export async function spend(userId: string) {
  const row = await store().usage.findOneAndUpdate({ _id: `${userId}:${new Date().toISOString().slice(0, 10)}` }, { $inc: { n: 1 } }, { upsert: true, returnDocument: "after" });
  if (row && row.n > DAILY) throw fail("Daily AI limit reached. Try again tomorrow.", 429);
}
