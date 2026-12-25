import { accessible, can, roleIn, roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

export const GET = api(async () => {
  const u = await requireUser();
  const all = await accessible(u.id);
  const get = (i: string) => all.get(i);
  const nodes = [...all.values()].map((n) => ({
    id: n._id, type: n.type, name: n.name, description: n.description, parentId: all.has(n.parentId ?? "") ? n.parentId : null,
    role: roleIn(get, u.id, n), starred: n.starredBy.includes(u.id), tags: n.tags ?? [], icon: n.icon ?? "", shared: n.members.length > 0, updatedAt: n.updatedAt, createdAt: n.createdAt,
  }));
  const rows = await db().ydocs.find({ _id: { $in: nodes.filter((n) => n.type === "doc").map((n) => n.id) } }, { projection: { links: 1 } }).toArray();
  const links = rows.flatMap((r) => (r.links ?? []).filter((t) => all.has(t)).map((t) => [r._id, t]));
  const inbox = (await db().notifications.find({ userId: u.id, read: false }).sort({ createdAt: -1 }).limit(50).toArray()).filter((n) => all.has(n.nodeId))
    .map((n) => ({ id: n._id, nodeId: n.nodeId, from: n.fromName, createdAt: n.createdAt }));
  return { user: u, nodes, links, inbox };
});

export const POST = api(async (req: Request) => {
  const u = await requireUser();
  const b = await req.json();
  const parentId: string | null = b.parentId || null;
  let ownerId = u.id;
  if (parentId) {
    const { node, role } = await roleOf(u.id, parentId);
    if (!node || node.type !== "folder" || !can(role, "editor")) return fail("Not allowed", 403);
    ownerId = node.ownerId;
  }
  const now = new Date();
  const type = b.type === "doc" ? "doc" : "folder";
  const _id = crypto.randomUUID();
  await db().nodes.insertOne({
    _id, type, name: String(b.name || "").trim() || (type === "doc" ? "Untitled" : "New folder"),
    description: "", parentId, ownerId, createdBy: u.id, members: [], starredBy: [], ...(Array.isArray(b.tags) ? { tags: [...new Set<string>(b.tags.map((t: unknown) => String(t).trim().toLowerCase().slice(0, 30)).filter(Boolean))].slice(0, 20) } : {}), createdAt: now, updatedAt: now,
  });
  return { id: _id };
});
