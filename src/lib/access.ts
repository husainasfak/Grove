import { db, type NodeDoc, type Role } from "./db";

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
  if (!node) return { node: null, role: null };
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
  let level = await nodes.find({ $or: [{ ownerId: uid }, { "members.userId": uid }] }).toArray();
  while (level.length) {
    level.forEach((n) => all.set(n._id, n));
    level = await nodes.find({ parentId: { $in: level.map((n) => n._id) }, _id: { $nin: [...all.keys()] } }).toArray();
  }
  return all;
}
