import { can, roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

/** body {state (base64 Yjs update), text}: fill a brand-new note with imported content. Never overwrites an existing note. */
export const POST = api(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const { node, role } = await roleOf(u.id, id);
  if (!node || node.type !== "doc" || !can(role, "editor")) return fail("Not found", 404);
  const b = await req.json();
  if (typeof b.state !== "string" || b.state.length > 12_000_000) return fail("Bad content");
  const { ydocs, nodes } = db();
  if (await ydocs.findOne({ _id: id }, { projection: { _id: 1 } })) return fail("Note already has content", 409);
  await ydocs.insertOne({ _id: id, state: Buffer.from(b.state, "base64"), text: String(b.text ?? "").slice(0, 2_000_000), links: [] });
  await nodes.updateOne({ _id: id }, { $set: { updatedAt: new Date() } });
});
