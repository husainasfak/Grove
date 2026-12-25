import { randomBytes } from "crypto";
import { roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };

async function owned(id: string) {
  const { node, role } = await roleOf((await requireUser()).id, id);
  if (!node || role !== "owner") throw fail("Only the owner can publish", 403);
  if (node.type !== "doc") throw fail("Only notes can be published");
  return node;
}

/** Turn the public read-only link on (idempotent) and return its token. */
export const POST = api(async (_: Request, { params }: Ctx) => {
  const node = await owned((await params).id);
  const publicToken = node.publicToken ?? randomBytes(18).toString("base64url");
  await db().nodes.updateOne({ _id: node._id }, { $set: { publicToken } });
  return { publicToken };
});

export const DELETE = api(async (_: Request, { params }: Ctx) => {
  const node = await owned((await params).id);
  await db().nodes.updateOne({ _id: node._id }, { $unset: { publicToken: "" } });
});
