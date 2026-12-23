import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

export const POST = api(async (req: Request, { params }: { params: Promise<{ token: string }> }) => {
  const u = await requireUser();
  const { token } = await params;
  const { accept } = await req.json();
  const { invites, nodes } = db();
  const inv = await invites.findOne({ _id: token, status: "pending" });
  if (!inv) return fail("This invitation is no longer valid", 404);
  if (accept) {
    const node = await nodes.findOne({ _id: inv.nodeId });
    if (!node) return fail("This item no longer exists", 404);
    if (node.ownerId !== u.id) {
      await nodes.updateOne({ _id: node._id }, { $pull: { members: { userId: u.id } } });
      await nodes.updateOne({ _id: node._id }, { $push: { members: { userId: u.id, role: inv.role } } });
    }
  }
  if (inv.email) await invites.updateOne({ _id: token }, { $set: { status: accept ? "accepted" : "declined" } }); // email "" = open link, stays valid
  return { nodeId: inv.nodeId };
});
