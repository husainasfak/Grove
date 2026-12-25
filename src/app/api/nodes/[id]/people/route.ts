import { peopleOf, roleOf } from "@/lib/access";
import { findUser } from "@/lib/auth";
import { api, fail, requireUser } from "@/lib/session";

/** Everyone who can open this note (for @mentions). */
export const GET = api(async (_: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  if (!(await roleOf(u.id, id)).role) return fail("Not found", 404);
  return Promise.all((await peopleOf(id)).map(findUser));
});
