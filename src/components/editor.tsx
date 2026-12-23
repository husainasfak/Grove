"use client";
import "@blocknote/core/fonts/inter.css";
import { BlockNoteSchema, defaultInlineContentSpecs, defaultStyleSpecs } from "@blocknote/core";
import { withCollaboration } from "@blocknote/core/yjs";
import { createReactInlineContentSpec, createReactStyleSpec, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { FileText } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import * as Y from "yjs";
import { Skeleton } from "@/components/ui/skeleton";
import { useWs } from "./shell";
import { useTheme } from "next-themes";
import { colorOf } from "./ui";

function WikiPill({ target, title }: { target: string; title: string }) {
  const ws = useWs();
  const router = useRouter();
  const n = ws.byId(target);
  const missing = ws.ready && !n;
  return (
    <a className="wikilink" data-missing={missing} href={`/app/${target}`} onClick={(e) => { e.preventDefault(); if (!missing) router.push(`/app/${target}`); }}>
      <FileText size={16} />{n?.name ?? (title || "Untitled")}
    </a>
  );
}

/** [[Wiki link]] — an inline pill pointing at another note/folder by id; the title follows renames. */
const WikiLink = createReactInlineContentSpec(
  { type: "wikilink", propSchema: { target: { default: "" }, title: { default: "" } }, content: "none" },
  { render: ({ inlineContent }) => <WikiPill target={inlineContent.props.target} title={inlineContent.props.title} /> },
);
/** Font size as a multiple of the block's text size ("2em" = 2x), set from the header toolbar. */
const FontSize = createReactStyleSpec({ type: "fontSize", propSchema: "string" }, { render: ({ value, contentRef }) => <span ref={contentRef} style={{ fontSize: value, lineHeight: 1.3 }} /> });
export const schema = BlockNoteSchema.create({ inlineContentSpecs: { ...defaultInlineContentSpecs, wikilink: WikiLink }, styleSpecs: { ...defaultStyleSpecs, fontSize: FontSize } });

export type Handle = { editor: ReturnType<typeof useCreateBlockNote>; provider: HocuspocusProvider };

export default function Editor({ docId, user, readOnly, onReady }: { docId: string; user: { id: string; name: string; email: string; image?: string | null }; readOnly: boolean; onReady: (h: Handle | null) => void }) {
  const [ctx, setCtx] = useState<{ ydoc: Y.Doc; provider: HocuspocusProvider } | null>(null);
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({ url: process.env.NEXT_PUBLIC_COLLAB_URL || `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/collab`, name: docId, document: ydoc, token: "cookie" });
    setCtx({ ydoc, provider });
    provider.on("synced", () => setSynced(true));
    const t = setTimeout(() => setSynced(true), 8000); // don't hide the editor forever if the server is unreachable
    return () => { clearTimeout(t); setSynced(false); setCtx(null); onReady(null); provider.destroy(); ydoc.destroy(); };
  }, [docId]); // eslint-disable-line
  return (
    <>
      {!synced && <div className="space-y-3 pt-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-5/6" /></div>}
      {ctx && <div className={synced ? undefined : "hidden"}><Inner {...ctx} docId={docId} user={user} readOnly={readOnly} onReady={onReady} /></div>}
    </>
  );
}

/**
 * Make pasted HTML from Google Docs, Word, ChatGPT or any web page survive BlockNote's parser:
 * styled spans become real bold/italic/underline/strike, source colors are dropped (they vanish on dark),
 * and headings or several paragraphs inside a list item are lifted out of the list instead of being flattened.
 */
function cleanPaste(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const body = doc.body;
  body.querySelectorAll("b[id^=docs-internal-guid]").forEach((b) => b.replaceWith(...b.childNodes)); // Docs wraps everything in a fake <b>
  body.querySelectorAll<HTMLElement>("span[style]").forEach((el) => {
    const st = el.style, w = st.fontWeight;
    let inner: Node[] = [...el.childNodes];
    const wrap = (tag: string) => { const t = doc.createElement(tag); t.append(...inner); inner = [t]; };
    if ((w === "bold" || +w >= 600) && !el.closest("h1,h2,h3,h4,h5,h6")) wrap("strong");
    if (st.fontStyle === "italic") wrap("em");
    if (st.textDecorationLine.includes("underline") || st.textDecoration.includes("underline")) wrap("u");
    if (st.textDecorationLine.includes("line-through") || st.textDecoration.includes("line-through")) wrap("s");
    if (inner[0] !== el.firstChild) el.replaceWith(...inner);
  });
  body.querySelectorAll<HTMLElement>("[style]").forEach((el) => { el.style.removeProperty("color"); el.style.removeProperty("background-color"); el.style.removeProperty("background"); });
  const rich = (li: Element) => li.querySelector(":scope > :is(h1,h2,h3,h4,h5,h6)") || li.querySelectorAll(":scope > :is(p,div)").length > 1;
  for (const list of [...body.querySelectorAll("ul,ol")].reverse()) {
    if (![...list.children].some(rich)) continue;
    const out = doc.createDocumentFragment();
    let cur: Element | null = null;
    for (const li of [...list.children]) {
      if (rich(li)) { cur = null; out.append(...li.childNodes); } else { if (!cur) out.append((cur = list.cloneNode(false) as Element)); cur.append(li); }
    }
    list.replaceWith(out);
  }
  return body.innerHTML;
}

function Inner({ ydoc, provider, docId, user, readOnly, onReady }: { ydoc: Y.Doc; provider: HocuspocusProvider; docId: string; user: { id: string; name: string; email: string; image?: string | null }; readOnly: boolean; onReady: (h: Handle | null) => void }) {
  const ws = useWs();
  const { resolvedTheme } = useTheme();
  const editor = useCreateBlockNote(withCollaboration({
    schema,
    collaboration: { provider: { awareness: provider.awareness ?? undefined }, fragment: ydoc.getXmlFragment("document-store"), user: { name: user.name, color: colorOf(user.id), id: user.id, email: user.email, image: user.image ?? "" } },
    uploadFile: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      if (!r.ok) throw new Error(await r.text());
      return (await r.json()).url;
    },
    placeholders: { default: "Type / for commands, [[ to link" },
    pasteHandler: ({ event, editor, defaultPasteHandler }) => {
      const html = event.clipboardData?.getData("text/html");
      // our own copy format and plain/markdown/files go through BlockNote untouched
      if (!html || event.clipboardData?.types.includes("blocknote/html")) return defaultPasteHandler();
      editor.pasteHTML(cleanPaste(html));
      return true;
    },
  }), [provider]);
  useEffect(() => { onReady({ editor, provider }); }, [editor, provider]); // eslint-disable-line

  return (
    <BlockNoteView editor={editor} theme={resolvedTheme === "light" ? "light" : "dark"} editable={!readOnly} formattingToolbar={false}>
      <SuggestionMenuController
        triggerCharacter="["
        minQueryLength={1}
        getItems={async (q) => {
          // BlockNote restarts the trigger on the 2nd "[", so the query is what follows "[[": require the first "[" before it
          const v = editor.prosemirrorView!;
          const from = v.state.selection.from;
          if (v.state.doc.textBetween(Math.max(0, from - q.length - 2), from - q.length) !== "[[") return [];
          const needle = q.toLowerCase();
          return ws.nodes
            .filter((n) => n.id !== docId && n.name.toLowerCase().includes(needle))
            .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
            .slice(0, 8)
            .map((n) => ({
              title: n.name,
              subtext: n.type === "folder" ? "Folder" : undefined,
              onItemClick: () => {
                const { state, dispatch } = v; // trigger + query are already removed; drop the leftover first "["
                const f = state.selection.from;
                if (state.doc.textBetween(f - 1, f) === "[") dispatch(state.tr.delete(f - 1, f));
                editor.insertInlineContent([{ type: "wikilink", props: { target: n.id, title: n.name } }, " "]);
              },
            }));
        }}
      />
    </BlockNoteView>
  );
}
