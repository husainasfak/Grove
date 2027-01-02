"use client";
import "@blocknote/core/fonts/inter.css";
import { BlockNoteSchema, defaultBlockSpecs, defaultInlineContentSpecs, defaultStyleSpecs, filterSuggestionItems, insertOrUpdateBlockForSlashMenu } from "@blocknote/core";
import { CommentsExtension, DefaultThreadStoreAuth } from "@blocknote/core/comments";
import { withCollaboration, YjsThreadStore } from "@blocknote/core/yjs";
import { createReactInlineContentSpec, createReactStyleSpec, getDefaultReactSlashMenuItems, SideMenuController, SuggestionMenuController, useCreateBlockNote } from "@blocknote/react";
import { FloatingComposerController, FloatingThreadController } from "@blocknote/react/comments";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { FileText, SquareCheckBig } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import * as Y from "yjs";
import { Skeleton } from "@/components/ui/skeleton";
import { collabUrl, FRAGMENT } from "@/lib/move-block";
import { BlockSideMenu, NoteContext } from "./blocks/block-menu";
import { day, Task } from "./blocks/task";
import { useWs } from "./shell";
import { useTheme } from "next-themes";
import { call, colorOf } from "./ui";

function WikiPill({ target, title }: { target: string; title: string }) {
  const ws = useWs();
  const router = useRouter();
  if (!ws) return <span className="wikilink"><FileText size={16} />{title || "Untitled"}</span>; // public page: no workspace, no links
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
/** @mention — an inline pill; the person is notified when it's inserted (see the "@" menu below). */
const Mention = createReactInlineContentSpec(
  { type: "mention", propSchema: { userId: { default: "" }, name: { default: "" } }, content: "none" },
  { render: ({ inlineContent }) => <span className="mention">@{inlineContent.props.name}</span> },
);
/** Font size as a multiple of the block's text size ("2em" = 2x), set from the header toolbar. */
const FontSize = createReactStyleSpec({ type: "fontSize", propSchema: "string" }, { render: ({ value, contentRef }) => <span ref={contentRef} style={{ fontSize: value, lineHeight: 1.3 }} /> });
/** Marker-pen highlight; value is a color name from HIGHLIGHTS, styled in globals.css (readable in light and dark). */
const Highlight = createReactStyleSpec({ type: "highlight", propSchema: "string" }, { render: ({ value, contentRef }) => <mark ref={contentRef} className="hl" data-hl={value} /> });
export const schema = BlockNoteSchema.create({ blockSpecs: { ...defaultBlockSpecs, task: Task() }, inlineContentSpecs: { ...defaultInlineContentSpecs, wikilink: WikiLink, mention: Mention }, styleSpecs: { ...defaultStyleSpecs, fontSize: FontSize, highlight: Highlight } });

export type Handle = { editor: ReturnType<typeof useCreateBlockNote>; provider: HocuspocusProvider };

type Props = { docId: string; user: { id: string; name: string; email: string; image?: string | null }; readOnly: boolean; onReady: (h: Handle | null) => void; publicToken?: string };

export default function Editor({ docId, user, readOnly, onReady, publicToken }: Props) {
  const [ctx, setCtx] = useState<{ ydoc: Y.Doc; provider: HocuspocusProvider } | null>(null);
  const [synced, setSynced] = useState(false);
  useEffect(() => {
    const ydoc = new Y.Doc();
    const provider = new HocuspocusProvider({ url: collabUrl(), name: docId, document: ydoc, token: publicToken ? `public:${publicToken}` : "cookie" });
    setCtx({ ydoc, provider });
    provider.on("synced", () => setSynced(true));
    const t = setTimeout(() => setSynced(true), 8000); // don't hide the editor forever if the server is unreachable
    return () => { clearTimeout(t); setSynced(false); setCtx(null); onReady(null); provider.destroy(); ydoc.destroy(); };
  }, [docId]); // eslint-disable-line
  return (
    <>
      {!synced && <div className="space-y-3 pt-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-5/6" /></div>}
      {ctx && <div className={synced ? undefined : "hidden"}><Inner {...ctx} docId={docId} user={user} readOnly={readOnly} onReady={onReady} isPublic={!!publicToken} /></div>}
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

/** Comments live in the note's own Yjs doc (map "threads"), so they sync live and are stored with it. Viewers can read them but not write. */
const noWrite = () => false;
function commentsFor(ydoc: Y.Doc, userId: string, readOnly: boolean, isPublic: boolean) {
  // public readers get an empty store: comment highlights exist in the text, but nobody's comments are exposed
  const map = isPublic ? new Y.Doc().getMap("threads") : ydoc.getMap("threads");
  const auth = new DefaultThreadStoreAuth(userId, "editor");
  if (readOnly) Object.assign(auth, { canCreateThread: noWrite, canAddComment: noWrite, canUpdateComment: noWrite, canDeleteComment: noWrite, canDeleteThread: noWrite, canResolveThread: noWrite, canUnresolveThread: noWrite, canAddReaction: noWrite, canDeleteReaction: noWrite });
  return CommentsExtension({
    threadStore: new YjsThreadStore(userId, map, auth),
    resolveUsers: async (ids) => isPublic ? [] : (await call<{ userId: string; name: string; image: string | null }[]>(`/api/users?ids=${ids.join(",")}`)).map((u) => ({ id: u.userId, username: u.name, avatarUrl: u.image ?? "" })),
  });
}

function Inner({ ydoc, provider, docId, user, readOnly, onReady, isPublic }: Omit<Props, "publicToken"> & { ydoc: Y.Doc; provider: HocuspocusProvider; isPublic: boolean }) {
  const ws = useWs();
  const people = useRef<Promise<{ userId: string; name: string }[]> | null>(null);
  const { resolvedTheme } = useTheme();
  const editor = useCreateBlockNote(withCollaboration({
    schema,
    collaboration: { showCursorLabels: "always", provider: { awareness: provider.awareness ?? undefined }, fragment: ydoc.getXmlFragment(FRAGMENT), user: { name: user.name, color: colorOf(user.id), id: user.id, email: user.email, image: user.image ?? "" } },
    uploadFile: async (file: File) => {
      const fd = new FormData();
      fd.append("file", file);
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      if (!r.ok) throw new Error(await r.text());
      return (await r.json()).url;
    },
    extensions: [commentsFor(ydoc, user.id, readOnly, isPublic)],
    placeholders: { default: "Type / for commands, [[ to link, @ to mention" },
    pasteHandler: ({ event, editor, defaultPasteHandler }) => {
      const html = event.clipboardData?.getData("text/html");
      // our own copy format and plain/markdown/files go through BlockNote untouched
      if (!html || event.clipboardData?.types.includes("blocknote/html")) return defaultPasteHandler();
      editor.pasteHTML(cleanPaste(html));
      return true;
    },
  }), [provider]);
  useEffect(() => { onReady({ editor, provider }); }, [editor, provider]); // eslint-disable-line

  /** BlockNote's own "/" items, with "Task" placed right after "Check List". */
  const slashItems = async (q: string) => {
    const items = getDefaultReactSlashMenuItems(editor);
    const at = items.findIndex((i) => i.title === "Check List");
    items.splice(at + 1, 0, { title: "Task", subtext: "A task for a day", aliases: ["task", "todo", "day"], group: items[at]?.group ?? "Basic blocks", icon: <SquareCheckBig size={18} />, onItemClick: () => { insertOrUpdateBlockForSlashMenu(editor, { type: "task", props: { day: day() } }); } });
    return filterSuggestionItems(items, q);
  };

  return (
    <NoteContext.Provider value={{ docId, fragment: ydoc.getXmlFragment(FRAGMENT), url: collabUrl() }}>
    <BlockNoteView editor={editor} slashMenu={false} sideMenu={false} className={isPublic ? "public-doc" : undefined} theme={resolvedTheme === "light" ? "light" : "dark"} editable={!readOnly} formattingToolbar={false}>
      {!readOnly && <SideMenuController sideMenu={BlockSideMenu} />}
      {!readOnly && <SuggestionMenuController triggerCharacter="/" getItems={slashItems} />}
      {!isPublic && <><FloatingComposerController /><FloatingThreadController /></>}
      {!readOnly && (
        <SuggestionMenuController
          triggerCharacter="@"
          getItems={async (q) => {
            people.current ??= call<{ userId: string; name: string }[]>(`/api/nodes/${docId}/people`).catch(() => []);
            const needle = q.toLowerCase();
            return (await people.current).filter((p) => p.userId !== user.id && p.name.toLowerCase().includes(needle)).slice(0, 8).map((p) => ({
              title: p.name,
              onItemClick: () => {
                editor.insertInlineContent([{ type: "mention", props: { userId: p.userId, name: p.name } }, " "]);
                call(`/api/nodes/${docId}/mention`, "POST", { userId: p.userId }).catch(() => {});
              },
            }));
          }}
        />
      )}
      <SuggestionMenuController
        triggerCharacter="["
        minQueryLength={1}
        getItems={async (q) => {
          // BlockNote restarts the trigger on the 2nd "[", so the query is what follows "[[": require the first "[" before it
          const v = editor.prosemirrorView!;
          const from = v.state.selection.from;
          if (v.state.doc.textBetween(Math.max(0, from - q.length - 2), from - q.length) !== "[[") return [];
          const needle = q.toLowerCase();
          return (ws?.nodes ?? [])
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
    </NoteContext.Provider>
  );
}
