import { db } from "@/lib/db";
import { api, requireUser } from "@/lib/session";

/** body {nodeId?}: mark mentions read (for one note, or everything). */
export const POST = api(async (req: Request) => {
  const u = await requireUser();
  const b = await req.json().catch(() => ({}));
  await db().notifications.updateMany({ userId: u.id, read: false, ...(b.nodeId ? { nodeId: String(b.nodeId) } : {}) }, { $set: { read: true } });
});
