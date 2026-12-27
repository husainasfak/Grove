/** Who is asking, about which page, and the page's text. */
import { roleOf } from "@/lib/access";
import { db } from "@/lib/db";
import { fail, requireUser } from "@/lib/session";

const MAX = 100_000; // characters; larger pages are refused rather than silently cut

export type Ctx = { params: Promise<{ id: string }> };

/** Any role may study a page; no role means it doesn't exist for you. */
export async function openPage({ params }: Ctx) {
  const user = await requireUser();
  const { id } = await params;
  const { node, role } = await roleOf(user.id, id);
  if (!node || !role || node.type !== "doc") throw fail("Not found", 404);
  return { user, id };
}

/** Saved by the collab server, so it can lag a few seconds behind typing. */
export async function pageText(id: string) {
  const text = (await db().ydocs.findOne({ _id: id }, { projection: { text: 1 } }))?.text ?? "";
  if (!text) throw fail("This page has no text yet. If you just typed it, wait a few seconds.");
  if (text.length > MAX) throw fail("This page is too long for AI study tools. Split it into smaller pages.", 413);
  return text;
}
