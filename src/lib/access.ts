import { db, type NodeDoc, type Role } from "./db";
import { store } from "./study/store";

const rank: Record<Role, number> = { viewer: 1, editor: 2, owner: 3 };
export const can = (role: Role | null, need: Role) => !!role && rank[role] >= rank[need];

/** Nearest ancestor (or self) that names the user decides the role. */
export function roleIn(get: (id: string) => NodeDoc | undefined | null, uid: string, node: NodeDoc): Role | null {
  for (let cur: NodeDoc | null | undefined = node; cur; cur = cur.parentId ? get(cur.parentId) : null) {
    if (cur.ownerId === uid) return "owner";
    const m = cur.members.find((m) => m.userId === uid);
    if (m) return m.role;
  }
  return null;
}

export async function roleOf(uid: string, id: string) {
  const { nodes } = db();
  const node = await nodes.findOne({ _id: id });
  if (!node || node.deletedAt) return { node: null, role: null };
  const chain = new Map<string, NodeDoc>([[node._id, node]]);
  for (let c: NodeDoc | null = node; c?.parentId; ) {
    c = await nodes.findOne({ _id: c.parentId });
    if (c) chain.set(c._id, c);
  }
  return { node, role: roleIn((i) => chain.get(i), uid, node) };
}

export async function descendants(id: string) {
  const { nodes } = db();
  const out: string[] = [];
  for (let level = [id]; level.length; ) {
    level = (await nodes.find({ parentId: { $in: level } }, { projection: { _id: 1 } }).toArray()).map((n) => n._id);
    out.push(...level);
  }
  return out;
}

export async function accessible(uid: string) {
  const { nodes } = db();
  const all = new Map<string, NodeDoc>();
  let level = await nodes.find({ deletedAt: { $exists: false }, $or: [{ ownerId: uid }, { "members.userId": uid }] }).toArray();
  while (level.length) {
    level.forEach((n) => all.set(n._id, n));
    level = await nodes.find({ deletedAt: { $exists: false }, parentId: { $in: level.map((n) => n._id) }, _id: { $nin: [...all.keys()] } }).toArray();
  }
  return all;
}

/** Permanently remove nodes and everything that hangs off them. */
export async function hardDelete(ids: string[]) {
  const { nodes, ydocs, invites, versions, notifications } = db();
  const { cards, summaries } = store();
  const all = [...new Set([...ids, ...(await Promise.all(ids.map(descendants))).flat()])];
  await Promise.all([nodes.deleteMany({ _id: { $in: all } }), ydocs.deleteMany({ _id: { $in: all } }), invites.deleteMany({ nodeId: { $in: all } }), versions.deleteMany({ nodeId: { $in: all } }), notifications.deleteMany({ nodeId: { $in: all } }), cards.deleteMany({ nodeId: { $in: all } }), summaries.deleteMany({ _id: { $in: all } })]);
}

/** Everyone who can open a node: owner and members of it and of every ancestor. */
export async function peopleOf(id: string) {
  const { nodes } = db();
  const ids = new Set<string>();
  for (let c = await nodes.findOne({ _id: id }); c; c = c.parentId ? await nodes.findOne({ _id: c.parentId }) : null) {
    ids.add(c.ownerId);
    c.members.forEach((m) => ids.add(m.userId));
  }
  return [...ids];
}
