import { api } from "@/lib/session";
import { answer } from "@/lib/study/ask";
import { spend } from "@/lib/study/limit";
import { openPage, pageText, type Ctx } from "@/lib/study/page";

export const POST = api(async (req: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  const { messages } = await req.json();
  const text = await pageText(id);
  await spend(user.id);
  return answer(text, messages);
});
