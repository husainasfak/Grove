import { Hocuspocus } from "@hocuspocus/server";
import * as Y from "yjs";
import { roleOf } from "../src/lib/access";
import { db } from "../src/lib/db";
import { auth } from "../src/lib/auth";

/** Realtime doc server; mounted on the Next.js HTTP server at /collab (see server/index.ts). */
export const collab = new Hocuspocus({
  async onAuthenticate({ documentName, requestHeaders, connectionConfig }) {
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
    await ydocs.updateOne({ _id: documentName }, { $set: { state: Y.encodeStateAsUpdate(document), text, links } }, { upsert: true });
    await nodes.updateOne({ _id: documentName }, { $set: { updatedAt: new Date() } });
  },
});
