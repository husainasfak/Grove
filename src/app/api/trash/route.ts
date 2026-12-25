import { hardDelete } from "@/lib/access";
import { db } from "@/lib/db";
import { api, requireUser } from "@/lib/session";

const DAYS = 30;

/** Trashed items the user owns; a folder's contents travel with it, so only the top of each deleted tree is listed. */
export const GET = api(async () => {
  const u = await requireUser();
  const { nodes } = db();
  const old = await nodes.find({ deletedAt: { $lt: new Date(Date.now() - DAYS * 864e5) } }, { projection: { _id: 1 } }).toArray();
  if (old.length) await hardDelete(old.map((n) => n._id)); // lazy purge
  const mine = await nodes.find({ ownerId: u.id, deletedAt: { $exists: true } }).toArray();
  const at = new Map(mine.map((n) => [n._id, +n.deletedAt!]));
  return mine.filter((n) => !n.parentId || at.get(n.parentId) !== +n.deletedAt!).sort((a, b) => +b.deletedAt! - +a.deletedAt!)
    .map((n) => ({ id: n._id, type: n.type, name: n.name, icon: n.icon ?? "", deletedAt: n.deletedAt }));
});
