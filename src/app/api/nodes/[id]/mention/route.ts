import { can, roleOf } from "@/lib/access";
import { findUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { sendMention } from "@/lib/mail";
import { api, fail, requireUser } from "@/lib/session";

/** body {userId}: tell a collaborator they were mentioned (in-app inbox + email). */
export const POST = api(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const u = await requireUser();
  const { id } = await params;
  const { userId } = await req.json();
  const { node, role } = await roleOf(u.id, id);
  if (!node || !can(role, "editor")) return fail("Not found", 404);
  if (typeof userId !== "string" || userId === u.id || !(await roleOf(userId, id)).role) return; // only people who can open it
  const { notifications } = db();
  const recent = await notifications.findOne({ userId, nodeId: id, read: false, createdAt: { $gt: new Date(Date.now() - 10 * 60_000) } });
  if (recent) return; // one ping per note per 10 minutes
  await notifications.insertOne({ _id: crypto.randomUUID(), userId, nodeId: id, fromId: u.id, fromName: u.name, createdAt: new Date(), read: false });
  const to = (await findUser(userId)).email;
  if (to) await sendMention({ to, from: u.name, what: node.name, link: `${new URL(req.url).origin}/app/${id}` });
});
