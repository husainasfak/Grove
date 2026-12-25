import { can, descendants, roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = api(async (req: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const b = await req.json();
  const { node, role } = await roleOf(u.id, id);
  if (!node || !role) return fail("Not found", 404);
  const { nodes } = db();
  if ("starred" in b) {
    await nodes.updateOne({ _id: id }, b.starred ? { $addToSet: { starredBy: u.id } } : { $pull: { starredBy: u.id } });
    return;
  }
  if (!can(role, "editor")) return fail("Read-only", 403);
  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof b.name === "string") set.name = b.name.trim().slice(0, 200) || node.name;
  if (typeof b.description === "string") set.description = b.description.slice(0, 1000);
  if (Array.isArray(b.tags)) set.tags = [...new Set<string>(b.tags.map((t: unknown) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 20);
  if (typeof b.icon === "string") set.icon = b.icon.slice(0, 8);
  if ("parentId" in b) {
    const target = b.parentId ? await roleOf(u.id, b.parentId) : null;
    if (target && (target.node?.type !== "folder" || !can(target.role, "editor"))) return fail("Can't move there", 403);
    if (!target && role !== "owner") return fail("Only the owner can move this to the top level", 403);
    const sub = await descendants(id);
    if (b.parentId === id || sub.includes(b.parentId)) return fail("Can't move a folder into itself");
    set.parentId = b.parentId || null;
    await nodes.updateMany({ _id: { $in: [id, ...sub] } }, { $set: { ownerId: target ? target.node!.ownerId : u.id } });
  }
  await nodes.updateOne({ _id: id }, { $set: set });
});

export const DELETE = api(async (_: Request, { params }: Ctx) => {
  const u = await requireUser();
  const { id } = await params;
  const { node, role } = await roleOf(u.id, id);
  if (!node || !role) return fail("Not found", 404);
  const { nodes } = db();
  // Shared-in member (not owner) deleting their share root = leave.
  if (role !== "owner" && node.members.some((m) => m.userId === u.id)) {
    await nodes.updateOne({ _id: id }, { $pull: { members: { userId: u.id } } });
    return;
  }
  if (!can(role, "editor")) return fail("Read-only", 403);
  const ids = [id, ...(await descendants(id))];
  await nodes.updateMany({ _id: { $in: ids }, deletedAt: { $exists: false } }, { $set: { deletedAt: new Date() } }); // trash; see /api/trash
});
