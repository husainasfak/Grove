import { db } from "@/lib/db";
import { api, fail, requireUser } from "@/lib/session";

export const POST = api(async (req: Request) => {
  await requireUser();
  const f = (await req.formData()).get("file") as File | null;
  if (!f) return fail("No file");
  if (f.size > 15 * 1024 * 1024) return fail("File too large (15 MB max)", 413);
  const _id = crypto.randomUUID();
  await db().files.insertOne({ _id, name: f.name, type: f.type || "application/octet-stream", data: new Uint8Array(await f.arrayBuffer()) });
  return { url: `/api/files/${_id}` };
});
