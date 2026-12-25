import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { roleOf } from "../src/lib/access";
import { db } from "../src/lib/db";
import { auth } from "../src/lib/auth";

/** Realtime doc server; mounted on the Next.js HTTP server at /collab (see server/index.ts). */
export const collab = new Hocuspocus({
  async onAuthenticate({ documentName, requestHeaders, connectionConfig, token }) {
    // public read-only link: token "public:<publicToken>" opens exactly the note it was made for
    if (String(token).startsWith("public:")) {
      const node = await db().nodes.findOne({ _id: documentName, type: "doc", publicToken: String(token).slice(7), deletedAt: { $exists: false } });
      if (!node) throw new Error("forbidden");
      connectionConfig.readOnly = true;
      return { uid: "public" };
    }
    const uid = (await auth.api.getSession({ headers: new Headers({ cookie: String(requestHeaders.cookie ?? "") }) }))?.user.id;
    if (!uid) throw new Error("unauthorized");
    const { node, role } = await roleOf(uid, documentName);
    if (!node || node.type !== "doc" || !role) { console.log("forbidden", { documentName, uid, node: node?._id, role }); throw new Error("forbidden"); }
    if (role === "viewer") connectionConfig.readOnly = true;
    return { uid };
  },
  async onLoadDocument({ document, documentName }) {
    const row = await db().ydocs.findOne({ _id: documentName });
    if (row) Y.applyUpdate(document, new Uint8Array((row.state as unknown as { buffer: Uint8Array }).buffer ?? row.state));
    return document;
  },
  async onStoreDocument({ document, documentName }) {
    const text = document.getXmlFragment("document-store").toString().replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const links = [...new Set([...document.getXmlFragment("document-store").toString().matchAll(/<wikilink[^>]*?target="([^"]+)"/g)].map((m) => m[1]))];
    const { ydocs, nodes } = db();
    if (!(await nodes.findOne({ _id: documentName }, { projection: { _id: 1 } }))) return; // deleted meanwhile
    await snapshot(documentName, document, text);
    await ydocs.updateOne({ _id: documentName }, { $set: { state: Y.encodeStateAsUpdate(document), text, links } }, { upsert: true });
    await nodes.updateOne({ _id: documentName }, { $set: { updatedAt: new Date() } });
  },
});

const GAP = 10 * 60_000, KEEP = 50;
/** Automatic version history: at most one snapshot per 10 minutes, only if the text changed, newest 50 kept. */
async function snapshot(nodeId: string, document: Y.Doc, text: string) {
  if (!text) return;
  const { versions } = db();
  const last = await versions.findOne({ nodeId }, { sort: { createdAt: -1 }, projection: { text: 1, createdAt: 1 } });
  if (last && (last.text === text.slice(0, 2000) || Date.now() - +last.createdAt < GAP)) return;
  await versions.insertOne({ _id: crypto.randomUUID(), nodeId, state: Y.encodeStateAsUpdate(document), text: text.slice(0, 2000), createdAt: new Date() });
  const old = await versions.find({ nodeId }, { projection: { _id: 1 } }).sort({ createdAt: -1 }).skip(KEEP).toArray();
  if (old.length) await versions.deleteMany({ _id: { $in: old.map((v) => v._id) } });
}
