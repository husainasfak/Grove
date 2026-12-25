import { can, roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

type Ctx = { params: Promise<{ id: string }> };
const b64 = (d: unknown) => Buffer.from(((d as { buffer?: Uint8Array }).buffer ?? d) as Uint8Array).toString("base64");

async function editable(id: string) {
  const { node, role } = await roleOf((await requireUser()).id, id);
  if (!node || node.type !== "doc" || !can(role, "editor")) throw fail("Not found", 404);
  return node;
}

/** List snapshots (newest first), or `?v=<id>` for one snapshot's Yjs state. */
export const GET = api(async (req: Request, { params }: Ctx) => {
  const node = await editable((await params).id);
  const { versions } = db();
  const v = new URL(req.url).searchParams.get("v");
  if (v) {
    const row = await versions.findOne({ _id: v, nodeId: node._id });
    return row ? { state: b64(row.state) } : fail("Not found", 404);
  }
  const rows = await versions.find({ nodeId: node._id }, { projection: { state: 0 } }).sort({ createdAt: -1 }).limit(50).toArray();
  return rows.map((r) => ({ id: r._id, label: r.label ?? "", createdAt: r.createdAt, preview: r.text.slice(0, 120) }));
});

/** Save a named snapshot of the state the client is looking at (used by "Save version" and before a restore). */
export const POST = api(async (req: Request, { params }: Ctx) => {
  const node = await editable((await params).id);
  const b = await req.json();
  if (typeof b.state !== "string" || b.state.length > 8_000_000) return fail("Bad snapshot");
  await db().versions.insertOne({ _id: crypto.randomUUID(), nodeId: node._id, state: Buffer.from(b.state, "base64"), text: String(b.text ?? "").slice(0, 2000), label: String(b.label ?? "").slice(0, 80), createdAt: new Date() });
});
