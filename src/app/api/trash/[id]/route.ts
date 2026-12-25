import { descendants, hardDelete } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

async function trashed(uid: string, id: string) {
  const node = await db().nodes.findOne({ _id: id, ownerId: uid, deletedAt: { $exists: true } });
  return node;
}

export const POST = api(async (_: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const node = await trashed(u.id, id);
  if (!node) return fail("Not found", 404);
  const { nodes } = db();
  const ids = [id, ...(await descendants(id))];
  await nodes.updateMany({ _id: { $in: ids }, deletedAt: node.deletedAt }, { $unset: { deletedAt: "" } }); // only what went to the trash together
  const parent = node.parentId ? await nodes.findOne({ _id: node.parentId }) : null;
  if (node.parentId && (!parent || parent.deletedAt)) await nodes.updateOne({ _id: id }, { $set: { parentId: null } }); // parent is gone: restore at top level
});

export const DELETE = api(async (_: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  if (!(await trashed(u.id, id))) return fail("Not found", 404);
  await hardDelete([id, ...(await descendants(id))]);
});
