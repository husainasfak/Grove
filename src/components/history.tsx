"use client";
import { yXmlFragmentToBlocks } from "@blocknote/core/yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import * as Y from "yjs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { ago, call, toast } from "./ui";
import { schema, type Handle } from "./editor";

type V = { id: string; label: string; createdAt: string; preview: string };
/* eslint-disable @typescript-eslint/no-explicit-any */
const plain = (bs: any[]): string => bs.map((b) => (Array.isArray(b.content) ? b.content.map((c: any) => c.text ?? c.props?.title ?? "").join("") : "") + " " + plain(b.children ?? [])).join(" ").replace(/\s+/g, " ").trim();
const toB64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };

function Preview({ blocks }: { blocks: any[] }) {
  const { resolvedTheme } = useTheme();
  const editor = useCreateBlockNote({ schema });
  useEffect(() => { editor.replaceBlocks(editor.document, blocks.length ? blocks : [{ type: "paragraph" }]); }, [editor, blocks]);
  return <BlockNoteView editor={editor} editable={false} formattingToolbar={false} sideMenu={false} theme={resolvedTheme === "light" ? "light" : "dark"} />;
}

/** Version history: automatic snapshots (see server/collab.ts) plus manual ones. Pick one to preview, restore it as a new edit. */
export default function HistorySheet({ id, h, open, onClose }: { id: string; h: Handle; open: boolean; onClose: () => void }) {
  const [list, setList] = useState<V[] | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<any[] | null>(null);
  const [label, setLabel] = useState("");
  const load = () => call<V[]>(`/api/nodes/${id}/versions`).then(setList).catch((e) => toast.error(e.message));
  useEffect(() => { if (open) { setSel(null); setBlocks(null); load(); } }, [open]); // eslint-disable-line
  const pick = async (v: string) => {
    setSel(v); setBlocks(null);
    try {
      const { state } = await call<{ state: string }>(`/api/nodes/${id}/versions?v=${v}`);
      const tmp = new Y.Doc();
      Y.applyUpdate(tmp, Uint8Array.from(atob(state), (c) => c.charCodeAt(0)));
      setBlocks(yXmlFragmentToBlocks(h.editor, tmp.getXmlFragment("document-store")) as any[]);
    } catch (e) { toast.error((e as Error).message); }
  };
  const snap = (label: string) => call(`/api/nodes/${id}/versions`, "POST", { state: toB64(Y.encodeStateAsUpdate(h.provider.document)), text: plain(h.editor.document as any[]), label });
  const save = async () => { try { await snap(label.trim() || "Saved version"); setLabel(""); toast("Version saved"); await load(); } catch (e) { toast.error((e as Error).message); } };
  const restore = async () => {
    if (!blocks) return;
    try {
      await snap("Before restore"); // so the restore itself can be undone from history
      h.editor.replaceBlocks(h.editor.document, blocks as never);
      toast("Version restored"); onClose();
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="flex w-full flex-col gap-4 p-6 sm:max-w-3xl">
        <SheetHeader className="space-y-1 pr-8 text-left"><SheetTitle className="font-display text-2xl font-medium">Version history</SheetTitle><SheetDescription>Snapshots are taken automatically while you edit. Restoring keeps a copy of the current text first.</SheetDescription></SheetHeader>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); save(); }}>
          <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Name this version (optional)" className="min-w-0 flex-1" />
          <Button type="submit" variant="outline">Save version</Button>
        </form>
        <div className="grid min-h-0 flex-1 gap-4 sm:grid-cols-[14rem_1fr]">
          <ScrollArea className="min-h-0 sm:pr-2">
            {!list && <p className="text-sm text-muted-foreground">Loading…</p>}
            {list?.length === 0 && <p className="text-sm text-muted-foreground">Nothing yet. Versions appear as you edit.</p>}
            <ul className="space-y-1">
              {list?.map((v) => (
                <li key={v.id}><button onClick={() => pick(v.id)} className={cn("w-full rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-accent", sel === v.id && "bg-accent")}>
                  <span className="block font-medium">{v.label || ago(v.createdAt)}</span>
                  <span className="block text-xs text-muted-foreground">{v.label ? ago(v.createdAt) + " · " : ""}{new Date(v.createdAt).toLocaleString()}</span>
                  {v.preview && <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground/80">{v.preview}</span>}
                </button></li>
              ))}
            </ul>
          </ScrollArea>
          <div className="flex min-h-0 flex-col gap-3 rounded-xl border p-3">
            {!sel && <p className="m-auto text-sm text-muted-foreground">Select a version to preview it</p>}
            {sel && (
              <>
                <ScrollArea className="min-h-0 flex-1">{blocks ? <Preview blocks={blocks} /> : <p className="text-sm text-muted-foreground">Loading…</p>}</ScrollArea>
                <Button onClick={restore} disabled={!blocks}>Restore this version</Button>
              </>
            )}
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
