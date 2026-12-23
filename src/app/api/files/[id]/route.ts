import { db } from "@/lib/db";
import { requireUser } from "@/lib/session";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  try { await requireUser(); } catch { return new Response("Unauthorized", { status: 401 }); }
  const f = await db().files.findOne({ _id: (await params).id });
  if (!f) return new Response("Not found", { status: 404 });
  const data = (f.data as unknown as { buffer: Uint8Array }).buffer ?? f.data;
  return new Response(data as BodyInit, { headers: { "Content-Type": f.type, "Cache-Control": "private, max-age=31536000, immutable" } });
}
