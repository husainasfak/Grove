import { findUser } from "@/lib/auth";
import { api, requireUser } from "@/lib/session";

/** `?ids=a,b` → names and avatars, for comment authors. */
export const GET = api(async (req: Request) => {
  await requireUser();
  const ids = (new URL(req.url).searchParams.get("ids") ?? "").split(",").filter(Boolean).slice(0, 50);
  return Promise.all(ids.map(findUser));
});
