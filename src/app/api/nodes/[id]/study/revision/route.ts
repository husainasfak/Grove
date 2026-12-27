import { api } from "@/lib/session";
import { spend } from "@/lib/study/limit";
import { openPage, pageText, type Ctx } from "@/lib/study/page";
import { build, load } from "@/lib/study/revision";

export const GET = api(async (_: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  return load(user.id, id);
});

export const POST = api(async (req: Request, ctx: Ctx) => {
  const { user, id } = await openPage(ctx);
  const { again } = await req.json().catch(() => ({}));
  return build(id, await pageText(id), again === true, () => spend(user.id));
});
