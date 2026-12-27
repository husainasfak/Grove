import { api, fail } from "@/lib/session";
import { spend } from "@/lib/study/limit";
import { openPage, pageText, type Ctx } from "@/lib/study/page";
import { generate, saved } from "@/lib/study/practice";
import { CARD_TYPES } from "@/lib/study/types";

export const GET = api(async (_: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  return saved(user.id, id);
});

export const POST = api(async (req: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  const { type, count } = await req.json();
  if (!CARD_TYPES.includes(type)) return fail("Pick a practice type");
  const text = await pageText(id);
  await spend(user.id);
  return generate(user.id, id, text, type, Math.min(10, Math.max(1, Math.floor(Number(count)) || 5)));
});
