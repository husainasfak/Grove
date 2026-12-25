"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { FileArchive, FileText, FolderUp, Folder, Globe, Link2, X } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { IconBtn, UserAvatar, call, toast } from "./ui";
import { NodeIcon, useWs } from "./shell";

export function DetailsDialog({ id }: { id: string | null }) {
  const ws = useWs();
  const n = id ? ws.byId(id) : undefined;
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  useEffect(() => { if (n) { setName(n.name); setDesc(n.description); } }, [n?.id]); // eslint-disable-line
  const close = () => ws.dialog(null);
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader><DialogTitle>Edit {n?.type}</DialogTitle><DialogDescription>Change the name and description.</DialogDescription></DialogHeader>
        <form onSubmit={async (e) => { e.preventDefault(); close(); await ws.patch(id!, { name, description: desc }); }} className="space-y-4">
          <div className="space-y-1.5"><Label htmlFor="d-name">Name</Label><Input id="d-name" value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="d-desc">Description</Label><Textarea id="d-desc" rows={3} className="resize-none" value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What lives here?" /></div>
          <DialogFooter className="gap-2 sm:gap-0"><Button type="button" variant="ghost" onClick={close}>Cancel</Button><Button disabled={!name.trim()}>Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function DeleteDialog({ id }: { id: string | null }) {
  const ws = useWs();
  const router = useRouter();
  const { id: active } = useParams<{ id?: string }>();
  const n = id ? ws.byId(id) : undefined;
  const [last, setLast] = useState(n);
  useEffect(() => { if (n) setLast(n); }, [n]);
  const leave = last && last.role !== "owner" && last.parentId === null;
  const go = async () => {
    ws.dialog(null);
    try {
      await call(`/api/nodes/${id}`, "DELETE");
      const inside = (x?: string): boolean => !!x && (x === id || inside(ws.byId(x)?.parentId ?? undefined));
      if (inside(active)) router.push(last?.parentId ? `/app/${last.parentId}` : "/app");
      await ws.refresh();
      toast(leave ? "Left" : "Moved to Trash");
    } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <AlertDialog open={!!id} onOpenChange={(o) => !o && ws.dialog(null)}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{leave ? `Leave “${last?.name}”?` : `Move “${last?.name}” to Trash?`}</AlertDialogTitle>
          <AlertDialogDescription>{leave ? "You'll lose access until someone invites you again." : last?.type === "folder" ? "This folder and everything inside it moves to Trash for everyone. You can restore it for 30 days." : "This note moves to Trash for everyone. You can restore it for 30 days."}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={go} className="bg-destructive text-white hover:bg-destructive/90">{leave ? "Leave" : "Move to Trash"}</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Touch-friendly alternative to drag & drop. */
export function MoveDialog({ id }: { id: string | null }) {
  const ws = useWs();
  const n = id ? ws.byId(id) : undefined;
  const blocked = new Set<string>();
  const mark = (x: string) => { blocked.add(x); ws.kids(x).forEach((k) => mark(k.id)); };
  if (id) mark(id);
  const rows: { n: { id: string; name: string }; depth: number }[] = [];
  const walk = (pid: string | null, depth: number) => ws.kids(pid).filter((k) => k.type === "folder" && !blocked.has(k.id) && k.role !== "viewer").forEach((k) => { rows.push({ n: k, depth }); walk(k.id, depth + 1); });
  walk(null, 0);
  const move = async (to: string | null) => { ws.dialog(null); await ws.patch(id!, { parentId: to }); toast(`Moved “${n?.name}”`); };
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && ws.dialog(null)}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader><DialogTitle>Move “{n?.name}”</DialogTitle><DialogDescription>Pick a destination folder.</DialogDescription></DialogHeader>
        <ScrollArea className="max-h-72 rounded-md border">
          <div className="p-1">
            {n?.role === "owner" && <Button variant="ghost" className="w-full justify-start" disabled={!n.parentId} onClick={() => move(null)}><Folder size={16} />Top level</Button>}
            {rows.map(({ n: f, depth }) => <Button key={f.id} variant="ghost" className="w-full justify-start" style={{ paddingLeft: 12 + depth * 16 }} disabled={f.id === n?.parentId} onClick={() => move(f.id)}><Folder size={16} /><span className="truncate">{f.name}</span></Button>)}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

type P = { userId: string; name: string; email: string; image?: string | null };
type Share = { publicToken: string | null; owner: P; members: (P & { role: string })[]; pending: { token: string; email: string; role: string }[]; link: { token: string; role: string } | null };

function RoleSelect({ v, on }: { v: string; on: (v: string) => void }) {
  return (
    <Select value={v} onValueChange={on}>
      <SelectTrigger className="h-9 w-[7.5rem] shrink-0"><SelectValue /></SelectTrigger>
      <SelectContent><SelectItem value="editor">Can edit</SelectItem><SelectItem value="viewer">Can view</SelectItem></SelectContent>
    </Select>
  );
}

function Person({ p, right }: { p: P; right: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 py-1.5">
      <UserAvatar name={p.name} id={p.userId} image={p.image} size={30} className="ring-0" />
      <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm">{p.name}</div><div className="truncate text-xs text-muted-foreground">{p.email}</div></div>
      {right}
    </div>
  );
}

export function ShareDialog({ id }: { id: string | null }) {
  const ws = useWs();
  const n = id ? ws.byId(id) : undefined;
  const [data, setData] = useState<Share | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState("");
  const [linkRole, setLinkRole] = useState("viewer");
  const load = async () => id && setData(await call<Share>(`/api/nodes/${id}/share`));
  useEffect(() => { setData(null); setEmail(""); setLink(""); if (id) load().catch((e) => toast.error(e.message)); }, [id]); // eslint-disable-line
  const act = async (method: string, body: object) => { try { await call(`/api/nodes/${id}/share`, method, body); await load(); await ws.refresh(); } catch (e) { toast.error((e as Error).message); } };

  async function copyLink(r = linkRole) {
    try {
      const x = await call<{ link: string }>(`/api/nodes/${id}/share`, "POST", { link: true, role: r });
      await navigator.clipboard.writeText(x.link); toast("Link copied"); await load();
    } catch (e) { toast.error((e as Error).message); }
  }
  const publicUrl = data?.publicToken ? `${location.origin}/p/${data.publicToken}` : "";
  async function publish(on: boolean) {
    try {
      const r = await call<{ publicToken?: string }>(`/api/nodes/${id}/public`, on ? "POST" : "DELETE");
      await load();
      if (on) { await navigator.clipboard.writeText(`${location.origin}/p/${r.publicToken}`).catch(() => {}); toast("Public link copied"); }
    } catch (e) { toast.error((e as Error).message); }
  }
  async function invite(e: React.FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      const r = await call<{ emailed: boolean; link: string }>(`/api/nodes/${id}/share`, "POST", { email, role });
      setLink(r.link);
      if (r.emailed) toast.success(`Invitation sent to ${email}`);
      else { toast("Email isn't configured — invite link copied instead"); navigator.clipboard.writeText(r.link).catch(() => {}); }
      setEmail(""); await load();
    } catch (e) { toast.error((e as Error).message); }
    setBusy(false);
  }
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && ws.dialog(null)}>
      <SheetContent side="right" className="flex w-full flex-col gap-5 p-6 sm:max-w-[420px]">
        <SheetHeader className="space-y-1 pr-8 text-left"><SheetTitle className="truncate font-display text-2xl font-medium">Invite to {n?.name}</SheetTitle><SheetDescription>{n?.type === "folder" ? "Access applies to everything inside this folder." : "Invite people to read or edit this note."}</SheetDescription></SheetHeader>
        <form onSubmit={invite} className="flex gap-2">
          <Input type="email" required placeholder="Name or email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-0 flex-1" />
          <RoleSelect v={role} on={setRole} />
          <Button disabled={busy}>Invite</Button>
        </form>
        {link && (
          <div className="space-y-2 rounded-xl border p-3">
            <p className="text-sm text-muted-foreground">Invite link. Send it to them directly.</p>
            <div className="flex gap-2">
              <Input readOnly value={link} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 text-xs" />
              <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(link).then(() => toast("Link copied"))}>Copy</Button>
            </div>
          </div>
        )}
        <ScrollArea className="min-h-0 flex-1 pr-3">
          {!data && <Skeleton className="h-10 w-full" />}
          {data && <Person p={data.owner} right={<span className="text-xs text-muted-foreground">Owner</span>} />}
          {data?.members.map((m) => <Person key={m.userId} p={m} right={<><RoleSelect v={m.role} on={(r) => act("POST", { userId: m.userId, role: r })} /><IconBtn label="Remove access" onClick={() => act("DELETE", { userId: m.userId })}><X size={16} /></IconBtn></>} />)}
          {data?.pending.map((p) => (
            <div key={p.token} className="flex items-center gap-3 py-1.5">
              <span className="grid size-[30px] place-items-center rounded-full border border-dashed text-muted-foreground">?</span>
              <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm">{p.email}</div><Badge variant="secondary" className="mt-0.5 font-normal">Pending · {p.role === "editor" ? "can edit" : "can view"}</Badge></div>
              <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={() => navigator.clipboard.writeText(`${location.origin}/invite/${p.token}`).then(() => toast("Invite link copied"))}><Link2 size={14} />Copy link</Button>
              <IconBtn label="Cancel invite" onClick={() => act("DELETE", { token: p.token })}><X size={16} /></IconBtn>
            </div>
          ))}
        </ScrollArea>
        <div className="space-y-2 border-t pt-4">
          <p className="text-sm">Anyone with the link can join as</p>
          <div className="flex gap-2">
            <RoleSelect v={data?.link?.role ?? linkRole} on={(r) => { setLinkRole(r); if (data?.link) copyLink(r); }} />
            <Button type="button" variant="outline" className="flex-1" onClick={() => copyLink(data?.link?.role ?? linkRole)}><Link2 size={16} />Copy link</Button>
          </div>
          {data?.link && <button type="button" className="text-xs text-muted-foreground underline-offset-4 hover:text-destructive hover:underline" onClick={() => act("DELETE", { token: data.link!.token })}>Turn off link</button>}
        </div>
        {n?.type === "doc" && (
          <div className="space-y-2 border-t pt-4">
            <p className="text-sm">Publish to the web</p>
            {publicUrl ? (
              <>
                <p className="text-xs text-muted-foreground">Anyone with this link can read the note, no sign-in needed. Comments stay private.</p>
                <div className="flex gap-2">
                  <Input readOnly value={publicUrl} onFocus={(e) => e.target.select()} className="min-w-0 flex-1 text-xs" />
                  <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(publicUrl).then(() => toast("Link copied"))}>Copy</Button>
                </div>
                <button type="button" className="text-xs text-muted-foreground underline-offset-4 hover:text-destructive hover:underline" onClick={() => publish(false)}>Stop publishing</button>
              </>
            ) : <Button type="button" variant="outline" className="w-full" onClick={() => publish(true)}><Globe size={16} />Create public link</Button>}
          </div>
        )}
        {n?.parentId && <p className="rounded-xl border p-3 text-sm text-muted-foreground">Access can also come from the parent folder <b className="font-medium text-foreground">{ws.byId(n.parentId)?.name}</b>.</p>}
      </SheetContent>
    </Sheet>
  );
}

/** Wraps each search word in <mark>. */
function Hl({ text, q }: { text: string; q: string }) {
  const words = q.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  if (!words.length) return <>{text}</>;
  return <>{text.split(new RegExp(`(${words.join("|")})`, "gi")).map((p, i) => (i % 2 ? <mark key={i} className="rounded-sm bg-yellow-300 px-0.5 text-black">{p}</mark> : p))}</>;
}

export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ws = useWs();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [content, setContent] = useState<{ id: string; snippet: string }[]>([]);
  useEffect(() => { if (open) { setQ(""); setContent([]); } }, [open]);
  useEffect(() => {
    if (q.trim().length < 2) { setContent([]); return; }
    const t = setTimeout(() => call<typeof content>(`/api/search?q=${encodeURIComponent(q)}`).then(setContent).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [q]);

  const path = (id: string): string => { const n = ws.byId(id); return n ? (n.parentId ? path(n.parentId) + " / " : "") + n.name : ""; };
  const lq = q.toLowerCase();
  const nameHits = ws.nodes.filter((n) => n.name.toLowerCase().includes(lq) || n.tags.some((t) => t.includes(lq.replace(/^#/, "")))).sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)).slice(0, 8).map((n) => ({ id: n.id, sub: n.parentId ? path(n.parentId) : "" }));
  const seen = new Set(nameHits.map((h) => h.id));
  const hits = content.filter((c) => !seen.has(c.id) && ws.byId(c.id));
  const go = (id: string) => { onClose(); router.push(`/app/${id}`); };
  const Item = ({ id, sub }: { id: string; sub: string }) => { const n = ws.byId(id)!; return (
    <CommandItem key={id} value={id} onSelect={() => go(id)} className="gap-3">
      <span className="text-muted-foreground"><NodeIcon n={n} /></span>
      <span className="min-w-0"><span className="block truncate"><Hl text={n.name} q={q.replace(/^#/, "")} /></span>{sub && <span className="block truncate text-xs text-muted-foreground"><Hl text={sub} q={q} /></span>}</span>
    </CommandItem>); };
  return (
    <CommandDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <CommandInput value={q} onValueChange={setQ} placeholder="Search notes and folders…" />
      <CommandList>
        <CommandEmpty>{q ? "No matches" : "Type to search names and note content"}</CommandEmpty>
        {nameHits.length > 0 && <CommandGroup heading="Names">{nameHits.map((h) => <Item key={h.id} {...h} />)}</CommandGroup>}
        {hits.length > 0 && <CommandGroup heading="In notes">{hits.map((h) => <Item key={h.id} id={h.id} sub={h.snippet} />)}</CommandGroup>}
      </CommandList>
    </CommandDialog>
  );
}

type Src = "notion" | "evernote" | "markdown";
const SOURCES: { id: Src; title: string; hint: string; accept: string }[] = [
  { id: "notion", title: "Notion", hint: "Export from Notion as Markdown & CSV, then choose the .zip", accept: ".zip" },
  { id: "evernote", title: "Evernote", hint: "Export notes or a notebook as .enex (text only, no attachments)", accept: ".enex" },
  { id: "markdown", title: "Markdown", hint: "A folder of .md files, single files, or a .zip. Subfolders and images are kept", accept: ".md,.markdown,.txt,.html,.htm,.zip" },
];

/** Import from Notion / Evernote / Markdown into the top level ("root") or into a folder. */
export function ImportDialog({ id }: { id: string | null }) {
  const ws = useWs();
  const router = useRouter();
  const [pick, setPick] = useState<Src>("markdown");
  const [busy, setBusy] = useState<{ done: number; total: number; label: string } | null>(null);
  const [res, setRes] = useState<{ folders: number; docs: number; images: number; skipped: string[]; failed: string[]; firstId?: string } | null>(null);
  const files = useRef<HTMLInputElement>(null), dir = useRef<HTMLInputElement>(null);
  const parent = id && id !== "root" ? id : null;
  useEffect(() => { if (id) { setRes(null); setBusy(null); } }, [id]);
  const close = () => !busy && ws.dialog(null);
  const run = async (list: File[], src: Src) => { // copy the FileList first: clearing the input empties it
    if (!list.length) return;
    setRes(null); setBusy({ done: 0, total: 1, label: "Reading files…" });
    try {
      const { importFiles } = await import("@/lib/import");
      const r = await importFiles(src, list, parent, (done, total, label) => setBusy({ done, total, label }));
      setRes(r); await ws.refresh();
      if (r.docs) toast.success(`Imported ${r.docs} ${r.docs === 1 ? "note" : "notes"}`);
    } catch (e) { toast.error((e as Error).message); }
    setBusy(null);
  };
  const cur = SOURCES.find((s) => s.id === pick)!;
  return (
    <Dialog open={!!id} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-lg">
        <DialogHeader><DialogTitle>Import notes</DialogTitle><DialogDescription>Into {parent ? <b className="font-medium text-foreground">{ws.byId(parent)?.name}</b> : "the top level of your workspace"}. Files are read in your browser.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Import from">
          {SOURCES.map((s) => <button key={s.id} role="radio" aria-checked={pick === s.id} disabled={!!busy} onClick={() => setPick(s.id)} className={cn("rounded-lg border px-3 py-2 text-sm transition-colors", pick === s.id ? "border-brand bg-brand/10 text-foreground" : "text-muted-foreground hover:text-foreground")}>{s.title}</button>)}
        </div>
        <p className="text-sm text-muted-foreground">{cur.hint}</p>
        <input ref={files} type="file" hidden multiple accept={cur.accept} onChange={(e) => { run([...(e.target.files ?? [])], pick); e.target.value = ""; }} />
        <input ref={dir} type="file" hidden multiple {...({ webkitdirectory: "" } as object)} onChange={(e) => { run([...(e.target.files ?? [])], pick); e.target.value = ""; }} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={!!busy} onClick={() => files.current?.click()}>{pick === "markdown" ? <FileText size={16} /> : <FileArchive size={16} />}Choose {pick === "markdown" ? "files" : "file"}</Button>
          {pick === "markdown" && <Button variant="outline" disabled={!!busy} onClick={() => dir.current?.click()}><FolderUp size={16} />Choose folder</Button>}
        </div>
        {busy && (
          <div className="space-y-1.5" aria-live="polite">
            <div className="h-1.5 overflow-hidden rounded-full bg-accent"><div className="h-full bg-brand transition-all" style={{ width: `${Math.round((busy.done / busy.total) * 100)}%` }} /></div>
            <p className="truncate text-xs text-muted-foreground">{busy.done}/{busy.total} · {busy.label}</p>
          </div>
        )}
        {res && (
          <div className="space-y-2 rounded-xl border p-3 text-sm">
            <p>Imported <b>{res.docs}</b> {res.docs === 1 ? "note" : "notes"}{res.folders > 0 && <>, {res.folders} {res.folders === 1 ? "folder" : "folders"}</>}{res.images > 0 && <>, {res.images} {res.images === 1 ? "image" : "images"}</>}.</p>
            {res.failed.length > 0 && <details className="text-destructive"><summary>{res.failed.length} failed</summary><ul className="mt-1 max-h-24 overflow-auto text-xs">{res.failed.map((f) => <li key={f}>{f}</li>)}</ul></details>}
            {res.skipped.length > 0 && <details className="text-muted-foreground"><summary>{res.skipped.length} skipped (not notes)</summary><ul className="mt-1 max-h-24 overflow-auto text-xs">{res.skipped.slice(0, 50).map((f) => <li key={f}>{f}</li>)}</ul></details>}
            {res.firstId && <Button size="sm" variant="outline" onClick={() => { ws.dialog(null); router.push(`/app/${parent ?? res.firstId}`); }}>Open</Button>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
