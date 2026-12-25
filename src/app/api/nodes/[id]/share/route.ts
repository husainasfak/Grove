import { randomBytes } from "crypto";
import { roleOf } from "@/lib/access";
import { findUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendInvite } from "@/lib/mail";
import { api, fail, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

async function owned(id: string) {
  const u = await requireUser();
  const { node, role } = await roleOf(u.id, id);
  if (!node || role !== "owner") throw fail("Only the owner can manage sharing", 403);
  return { u, node };
}

export const GET = api(async (_: Request, { params }: Ctx) => {
  const { node } = await owned((await params).id);
  const { invites } = db();
  return {
    publicToken: node.publicToken ?? null,
    owner: await findUser(node.ownerId),
    members: await Promise.all(node.members.map(async (m) => ({ ...(await findUser(m.userId)), role: m.role }))),
    pending: (await invites.find({ nodeId: node._id, status: "pending", email: { $ne: "" } }).toArray()).map((i) => ({ token: i._id, email: i.email, role: i.role })),
    link: await invites.findOne({ nodeId: node._id, status: "pending", email: "" }).then((i) => (i ? { token: i._id, role: i.role } : null)),
  };
});

// body: {email, role} invite · {userId, role} change role · {token} cancel invite
export const POST = api(async (req: Request, { params }: Ctx) => {
  const { u, node } = await owned((await params).id);
  const b = await req.json();
  const role = b.role === "viewer" ? "viewer" : "editor";
  const { invites, nodes } = db();
  if (b.userId) {
    await nodes.updateOne({ _id: node._id, "members.userId": b.userId }, { $set: { "members.$.role": role } });
    return;
  }
  const base = process.env.APP_URL || new URL(req.url).origin;
  if (b.link) { // open invite link: anyone signed in who opens it can join with this role
    let l = await invites.findOne({ nodeId: node._id, email: "", status: "pending" });
    if (l) await invites.updateOne({ _id: l._id }, { $set: { role } });
    else await invites.insertOne((l = { _id: randomBytes(24).toString("hex"), nodeId: node._id, email: "", role, invitedBy: u.id, status: "pending", createdAt: new Date() }));
    return { link: `${base}/invite/${l._id}` };
  }
  const email = String(b.email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return fail("Enter a valid email");
  if (email === u.email) return fail("That's you");
  let inv = await invites.findOne({ nodeId: node._id, email, status: "pending" });
  if (inv) await invites.updateOne({ _id: inv._id }, { $set: { role } });
  else await invites.insertOne((inv = { _id: randomBytes(24).toString("hex"), nodeId: node._id, email, role, invitedBy: u.id, status: "pending", createdAt: new Date() }));
  const link = `${base}/invite/${inv._id}`;
  const emailed = await sendInvite({ to: email, inviter: u.name, what: node.name, role, link });
  return { emailed, link };
});

export const DELETE = api(async (req: Request, { params }: Ctx) => {
  const { node } = await owned((await params).id);
  const b = await req.json();
  if (b.userId) await db().nodes.updateOne({ _id: node._id }, { $pull: { members: { userId: b.userId } } });
  if (b.token) await db().invites.deleteOne({ _id: b.token, nodeId: node._id });
});
