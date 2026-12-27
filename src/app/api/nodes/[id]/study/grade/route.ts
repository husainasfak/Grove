import { api } from "@/lib/session";
import { spend } from "@/lib/study/limit";
import { openPage, type Ctx } from "@/lib/study/page";
import { card, grade, selfMark } from "@/lib/study/practice";

export const POST = api(async (req: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  const b = await req.json();
  const c = await card(user.id, id, b.cardId);
  if (c.type === "flashcard") {
    // without a verdict this only reveals the back of the card
    return typeof b.correct === "boolean" ? selfMark(c, b.correct) : { answer: c.answer };
  }
  return grade(c, String(b.answer ?? "").trim().slice(0, 4000), () => spend(user.id));
});
