import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";

export const FRAGMENT = "document-store";
export const collabUrl = () => process.env.NEXT_PUBLIC_COLLAB_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/collab`;

function findBlock(el: Y.XmlFragment, id: string): Y.XmlElement | undefined {
  for (const child of el.toArray()) {
    if (!(child instanceof Y.XmlElement)) continue;
    if (child.nodeName === "blockContainer" && child.getAttribute("id") === id) return child;
    const found = findBlock(child, id);
    if (found) return found;
  }
}

/**
 * Appends a copy of one block (with its nested blocks) to the end of another note.
 * Resolves only once the server has the change, so the caller can safely delete the original.
 * If it rejects, the original must be kept (worst case the block ends up in both notes).
 */
export async function copyBlockToNote(from: Y.XmlFragment, blockId: string, url: string, noteId: string, timeout = 8000) {
  const ydoc = new Y.Doc();
  const provider = new HocuspocusProvider({ url, name: noteId, document: ydoc, token: "cookie" });
  const until = async (ok: () => boolean) => {
    for (const end = Date.now() + timeout; !ok(); await new Promise((r) => setTimeout(r, 50))) if (Date.now() > end) throw new Error("Couldn't reach that note. Nothing was moved.");
  };
  try {
    await until(() => provider.isSynced);
    const block = findBlock(from, blockId);
    if (!block) throw new Error("That block no longer exists.");
    const fragment = ydoc.getXmlFragment(FRAGMENT);
    ydoc.transact(() => {
      let group = fragment.toArray().find((c): c is Y.XmlElement => c instanceof Y.XmlElement && c.nodeName === "blockGroup");
      if (!group) fragment.push([(group = new Y.XmlElement("blockGroup"))]); // a note that was never opened
      group.push([block.clone()]);
    });
    await until(() => !provider.hasUnsyncedChanges);
  } finally {
    provider.destroy();
    ydoc.destroy();
  }
}

/** Adds a paragraph holding a [[link]] to `to` at the end of note `noteId`. */
export async function linkNotes(url: string, noteId: string, to: { id: string; name: string }) {
  const draft = new Y.Doc(); // a type has to live in a doc before it can be cloned
  const block = new Y.XmlElement("blockContainer"), paragraph = new Y.XmlElement("paragraph"), link = new Y.XmlElement("wikilink");
  const id = crypto.randomUUID();
  block.setAttribute("id", id);
  link.setAttribute("target", to.id);
  link.setAttribute("title", to.name);
  draft.getXmlFragment(FRAGMENT).push([block]);
  block.push([paragraph]);
  paragraph.push([link]);
  try { await copyBlockToNote(draft.getXmlFragment(FRAGMENT), id, url, noteId); } finally { draft.destroy(); }
}
