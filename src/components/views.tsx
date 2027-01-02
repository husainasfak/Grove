"use client";
import { motion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Download, FileCode, FileText, FilePlus, FolderPlus, History, Upload, Link2, MoreHorizontal, Share2, SmilePlus, Star, Trash2, Undo2, Users, X } from "lucide-react";
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { IconBtn, UserAvatar, ago, call, toast } from "./ui";
import { NodeIcon, byRecent, canEdit, useWs, type N } from "./shell";
import { TopBar } from "./topbar";
import { DocToolbar } from "./doc-toolbar";
import { Study } from "./study/panel";
import type { Handle } from "./editor";

const Editor = dynamic(() => import("./editor"), { ssr: false, loading: () => <div className="space-y-3 pt-2"><Skeleton className="h-4 w-2/3" /><Skeleton className="h-4 w-1/2" /></div> });

const HistorySheet = dynamic(() => import("./history"), { ssr: false });

const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.15 } };

export function Node() {
  const { id } = useParams<{ id: string }>();
  const ws = useWs();
  const n = ws.byId(id);
  const [waited, setWaited] = useState(false);
  useEffect(() => { setWaited(false); const t = setTimeout(() => setWaited(true), 1500); return () => clearTimeout(t); }, [id]);
  if (!n) return waited && ws.ready ? (
    <><TopBar /><div className="px-6 pt-24 text-center"><h1 className="text-2xl">Not found</h1><p className="mt-2 text-muted-foreground">This item doesn&apos;t exist or you don&apos;t have access.</p><Button asChild variant="outline" className="mt-6"><Link href="/app">Go home</Link></Button></div></>
  ) : <><TopBar loading /><div className="mx-auto max-w-[900px] space-y-4 px-6 pt-16 md:px-8"><Skeleton className="h-11 w-1/2" /><Skeleton className="h-4 w-1/4" /><Skeleton className="mt-8 h-4 w-full" /><Skeleton className="h-4 w-5/6" /><Skeleton className="h-4 w-2/3" /></div></>;
  return n.type === "folder" ? <FolderView key={n.id} n={n} /> : <DocView key={n.id} n={n} />;
}

function Crumbs({ n, parentOnly }: { n: N; parentOnly?: boolean }) {
  const ws = useWs();
  const chain: N[] = [];
  for (let c: N | undefined = ws.byId(n.parentId ?? ""); c; c = ws.byId(c.parentId ?? "")) chain.unshift(c);
  return (
    <Breadcrumb className="min-w-0">
      <BreadcrumbList className="flex-nowrap gap-1.5 text-sm sm:gap-1.5">
        {chain.map((c, i) => {
          const hide = i < chain.length - 1 && "hidden sm:inline-flex";
          return (
            <Fragment key={c.id}>
              <BreadcrumbItem className={cn("min-w-0", hide)}><BreadcrumbLink asChild><Link href={`/app/${c.id}`} className="max-w-[140px] truncate">{c.name}</Link></BreadcrumbLink></BreadcrumbItem>
              {!(parentOnly && i === chain.length - 1) && <BreadcrumbSeparator className={cn(hide && "hidden sm:block")} />}
            </Fragment>
          );
        })}
        {!parentOnly && <BreadcrumbItem className="min-w-0"><BreadcrumbPage className="truncate">{n.name}</BreadcrumbPage></BreadcrumbItem>}
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/** Borderless text field that autosaves; follows remote changes while unfocused. */
function Inline({ value, onSave, className, placeholder, multiline, disabled, selectIfDefault }: { value: string; onSave: (v: string) => void; className: string; placeholder: string; multiline?: boolean; disabled?: boolean; selectIfDefault?: boolean }) {
  const [v, setV] = useState(value);
  const el = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { if (document.activeElement !== el.current) setV(value); }, [value]);
  useEffect(() => { if (selectIfDefault && (value === "Untitled" || value === "New folder")) { el.current?.focus(); el.current?.select(); } }, []); // eslint-disable-line
  useEffect(() => { const e = el.current; if (multiline && e) { e.style.height = "0"; e.style.height = e.scrollHeight + "px"; } }, [v, multiline]);
  const change = (x: string) => { setV(x); clearTimeout(t.current); t.current = setTimeout(() => onSave(x), 500); };
  const P = { ref: el, value: v, placeholder, disabled, className: cn("h-auto min-h-0 w-full resize-none rounded-none border-0 bg-transparent p-0 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0 disabled:opacity-100 placeholder:text-muted-foreground/40", className), onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => change(e.target.value), onBlur: () => { clearTimeout(t.current); if (v !== value) onSave(v); } };
  return multiline ? <Textarea rows={1} {...P} /> : <Input {...P} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} />;
}

const EMOJI = ("📝 📄 📁 📚 📖 📌 ⭐ 💡 🎯 ✅ 📅 🗂️ 🧠 💼 🏠 ✈️ 🍽️ 💰 🔬 🎨 🎵 🚀 🔥 ❤️ 🌱 " +
  "📊 📈 📋 📎 🔖 🔍 🔒 🔑 🛠️ ⚙️ 💻 📱 🖥️ 🌐 ☁️ 📦 🧪 🧬 🧮 📐 " +
  "🏆 🥇 🎓 🏫 📣 💬 📧 📞 🗓️ ⏰ ⌛ 🔔 " +
  "😀 😎 🤔 🥳 🤝 👍 👀 🙌 💪 🎉 🎁 🎮 🎬 📷 🎤 🎧 " +
  "🌍 🗺️ 🏖️ ⛰️ 🌳 🌸 🌙 ☀️ ⚡ 🌈 ❄️ 🌊 " +
  "🍎 🍕 ☕ 🍰 🥗 🏃 🧘 🚗 🚲 🐶 🐱 🦋 " +
  "💎 🧩 🪴 🛒 🏦 ⚖️ 🧾 📜 🚩 ❓ ❗ 🔗").split(" ");

/** Page icon: pick a preset, or paste/type any emoji. */
function IconPicker({ n, ed }: { n: N; ed: boolean }) {
  const ws = useWs();
  const set = (icon: string) => ws.patch(n.id, { icon });
  if (!ed && !n.icon) return null;
  return (
    <Popover>
      <PopoverTrigger asChild disabled={!ed}>
        {n.icon ? <button aria-label="Change icon" className="mb-2 rounded-lg p-1 text-5xl leading-none transition-colors hover:bg-accent">{n.icon}</button>
          : <Button variant="ghost" size="sm" className="mb-2 -ml-2 text-muted-foreground"><SmilePlus size={16} />Add icon</Button>}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-2 p-2">
        <div className="grid max-h-64 grid-cols-8 gap-1 overflow-y-auto">{EMOJI.map((e) => <button key={e} className="rounded-md p-1 text-xl hover:bg-accent" onClick={() => set(e)}>{e}</button>)}</div>
        {n.icon && <Button type="button" size="sm" variant="outline" className="w-full" onClick={() => set("")}>Remove icon</Button>}
      </PopoverContent>
    </Popover>
  );
}

/** Lowercase tags under the title; Enter or comma adds, × removes. */
function TagBar({ n, ed }: { n: N; ed: boolean }) {
  const ws = useWs();
  const [v, setV] = useState("");
  const add = () => { const t = v.trim().replace(/^#/, "").toLowerCase(); setV(""); if (t && !n.tags.includes(t)) ws.patch(n.id, { tags: [...n.tags, t] }); };
  if (!ed && !n.tags.length) return null;
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      {n.tags.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-full bg-accent px-2.5 py-0.5 text-xs text-muted-foreground">#{t}{ed && <button aria-label={`Remove ${t}`} className="hover:text-foreground" onClick={() => ws.patch(n.id, { tags: n.tags.filter((x) => x !== t) })}><X size={12} /></button>}</span>
      ))}
      {ed && <input value={v} onChange={(e) => setV(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} placeholder={n.tags.length ? "+ tag" : "+ Add tag"} className="w-20 bg-transparent text-xs outline-none placeholder:text-muted-foreground/60" />}
    </div>
  );
}

/** Quiet list: icon, name, location, edited. 48px rows, hairline dividers. */
export function NodeRows({ nodes, showPath }: { nodes: N[]; showPath?: boolean }) {
  const ws = useWs();
  return (
    <ul className="divide-y overflow-hidden rounded-xl border">
      {nodes.map((n) => (
        <li key={n.id}>
          <Link href={`/app/${n.id}`} className="group flex h-12 items-center gap-3 px-4 transition-colors hover:bg-accent/50">
            <span className="text-muted-foreground group-hover:text-foreground"><NodeIcon n={n} /></span>
            <span className="min-w-0 flex-1 truncate text-sm">{n.name}</span>
            {n.shared && <Users size={16} className="shrink-0 text-muted-foreground/50" />}
            {n.role !== "owner" && <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{n.role === "editor" ? "Can edit" : "View only"}</span>}
            {showPath && n.parentId && <span className="hidden max-w-[160px] shrink-0 truncate text-xs text-muted-foreground sm:block">{ws.byId(n.parentId)?.name}</span>}
            <span className="w-20 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-muted-foreground">{ago(n.updatedAt)}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Board-style cards: serif title, meta line, owner avatar. */
function NodeCards({ nodes }: { nodes: N[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {nodes.map((n) => (
        <li key={n.id}>
          <Link href={`/app/${n.id}`} className="flex h-[92px] flex-col justify-between rounded-xl border bg-card p-4 transition-colors hover:border-brand/40">
            <span className="flex items-center gap-2"><NodeIcon n={n} size={18} /><span className="truncate font-display text-lg leading-6">{n.name}</span>{n.shared && <Users size={14} className="shrink-0 text-muted-foreground/60" />}</span>
            <span className="flex items-center justify-between text-xs text-muted-foreground"><span>{n.type === "folder" ? "Folder" : "Note"} · {ago(n.updatedAt)}</span>{n.role !== "owner" && <span>{n.role === "editor" ? "Can edit" : "View only"}</span>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Share and download in one place. With nothing to download (folders) it's a plain Share button. */
function ShareBtn({ n, onExport }: { n: N; onExport?: (k: "pdf" | "md") => void }) {
  const ws = useWs();
  const share = n.role === "owner" ? () => ws.dialog({ kind: "share", id: n.id }) : null;
  if (!onExport) return share ? <Button size="sm" onClick={share}><Share2 size={16} /><span className="hidden sm:inline">Share</span></Button> : null;
  const item = (icon: ReactNode, title: string, hint: string, onClick: () => void) => (
    <DropdownMenuItem onClick={onClick} className="cursor-pointer gap-3 rounded-lg p-2">
      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand/10 text-brand">{icon}</span>
      <span className="min-w-0"><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
    </DropdownMenuItem>
  );
  const label = share ? "Share & Download" : "Download";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" aria-label={label} className="group rounded-full">
          {share ? <Share2 size={16} /> : <Download size={16} />}<span className="hidden sm:inline">{label}</span>
          <ChevronDown size={14} className="hidden transition-transform group-data-[state=open]:rotate-180 sm:block" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8} className="w-72 p-1.5">
        {share && <>{item(<Users size={18} />, "Share with people", "Invite others or copy a link", share)}<DropdownMenuSeparator /></>}
        {item(<FileText size={18} />, "Download as PDF", "Best for printing and sending", () => onExport("pdf"))}
        {item(<FileCode size={18} />, "Download as Markdown", "Editable plain-text file", () => onExport("md"))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FolderView({ n }: { n: N }) {
  const ws = useWs();
  const ed = canEdit(n);
  const kids = ws.kids(n.id);
  return (
    <motion.div {...fade}>
      <TopBar right={<>
        <ShareBtn n={n} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><IconBtn label="More"><MoreHorizontal size={16} /></IconBtn></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => ws.patch(n.id, { starred: !n.starred })}><Star size={16} className="mr-2" />{n.starred ? "Unstar" : "Star"}</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </>}><Crumbs n={n} /></TopBar>
      <div className="mx-auto max-w-5xl px-4 pb-24 pt-8 sm:px-6 md:px-8 md:pt-12">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <IconPicker n={n} ed={ed} />
            <Inline value={n.name} disabled={!ed} onSave={(name) => name.trim() && ws.patch(n.id, { name })} className="font-display font-medium tracking-tight text-[32px] leading-10 md:text-[44px] md:leading-[52px]" placeholder="Folder name" selectIfDefault />
            <TagBar n={n} ed={ed} />
        <Inline multiline value={n.description} disabled={!ed} onSave={(description) => ws.patch(n.id, { description })} className="mt-2 text-base leading-6 text-muted-foreground md:text-base" placeholder={ed ? "Add a description" : ""} />
          </div>
          {ed && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => ws.dialog({ kind: "import", id: n.id })}><Upload size={16} />Import</Button><Button variant="outline" onClick={() => ws.create("folder", n.id)}><FolderPlus size={16} />New folder</Button><Button onClick={() => ws.create("doc", n.id)}><FilePlus size={16} />New file</Button></div>}
        </div>
        <div className="mt-10">{kids.length ? <NodeCards nodes={kids} /> : <div className="rounded-[14px] border-[1.5px] border-dashed border-brand/35 px-4 py-14 text-center"><p className="text-sm text-muted-foreground">Nothing planted here yet</p>{ed && <Button className="mt-4" onClick={() => ws.create("doc", n.id)}>New file</Button>}</div>}</div>
      </div>
    </motion.div>
  );
}

// replace [[wiki links]] (custom inline content) with plain text so exporters only see default types
function flatten(x: unknown, ws: ReturnType<typeof useWs>, md: boolean): unknown {
  if (Array.isArray(x)) return x.map((i) => flatten(i, ws, md));
  if (x && typeof x === "object") {
    const o = x as Record<string, unknown>;
    if (o.type === "task") { // exporters only know default blocks: a task becomes a checklist item with its date
      const p = o.props as { done: boolean; day: string };
      const text = p.day ? [{ type: "text", text: ` (${p.day})`, styles: {} }] : [];
      return { ...o, type: "checkListItem", props: { checked: p.done }, content: [...(flatten(o.content, ws, md) as unknown[]), ...text], children: flatten(o.children, ws, md) };
    }
    if (o.type === "wikilink") { const p = o.props as { target: string; title: string }; const t = ws.byId(p.target)?.name ?? p.title; return { type: "text", text: md ? `[[${t}]]` : t, styles: {} }; }
    return Object.fromEntries(Object.entries(o).filter(([k]) => k !== "fontSize" && k !== "highlight").map(([k, v]) => [k, flatten(v, ws, md)])); // exporters only know default styles
  }
  return x;
}

/** Words in a document, nested blocks included (wiki links count as their title). */
function wordsIn(blocks: any[]): number { // eslint-disable-line @typescript-eslint/no-explicit-any
  return blocks.reduce((sum, b) => {
    const text = Array.isArray(b.content) ? b.content.map((c: any) => c.text ?? c.props?.title ?? "").join("") : ""; // eslint-disable-line @typescript-eslint/no-explicit-any
    return sum + (text.match(/\S+/g)?.length ?? 0) + wordsIn(b.children ?? []);
  }, 0);
}

type OItem = { id: string; level: number; text: string };
/** H1–H3 of a document, in order (nested blocks included). */
function outlineOf(blocks: unknown[]): OItem[] {
  const out: OItem[] = [];
  const walk = (bs: any[]) => bs.forEach((b) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (b.type === "heading" && b.props.level <= 3) { const text = (b.content as any[]).map((c) => c.text ?? c.props?.title ?? "").join("").trim(); if (text) out.push({ id: b.id, level: b.props.level, text }); } // eslint-disable-line @typescript-eslint/no-explicit-any
    walk(b.children ?? []);
  });
  walk(blocks);
  return out;
}

function Backlinks({ id }: { id: string }) {
  const ws = useWs();
  const from = [...new Set(ws.links.filter(([, t]) => t === id).map(([f]) => f))].map((f) => ws.byId(f)).filter(Boolean) as N[];
  if (!from.length) return null;
  return (
    <section className="mt-16">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-normal text-muted-foreground"><Link2 size={16} />Linked from {from.length} {from.length === 1 ? "note" : "notes"}</h2>
      <NodeRows nodes={from} showPath />
    </section>
  );
}

type Ptr = { id: number; name: string; color: string; x: number; y: number };

/** Other people's live mouse pointers, drawn over the note. Positions are relative to the note column, so they follow scrolling. */
function Pointers({ h }: { h: Handle }) {
  const [pts, setPts] = useState<Ptr[]>([]);
  useEffect(() => {
    const aw = h.provider.awareness!;
    const sync = () => setPts([...aw.getStates()].filter(([id, s]) => id !== aw.clientID && s.user && s.pointer).map(([id, s]) => ({ id, name: s.user.name, color: s.user.color, x: s.pointer.x, y: s.pointer.y })));
    aw.on("change", sync); sync();
    return () => { aw.off("change", sync); };
  }, [h]);
  return (
    <div className="pointer-events-none absolute inset-0 z-20" aria-hidden>
      {pts.map((p) => (
        <div key={p.id} className="absolute left-0 top-0 transition-transform duration-75 ease-linear" style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
          <svg width="16" height="20" viewBox="0 0 16 20" className="drop-shadow"><path d="M1 1l13 8.5-5.7 1.6L6 17.5z" fill={p.color} stroke="#10150a" strokeWidth="1" strokeLinejoin="round" /></svg>
          <span className="ml-3 -mt-1 block w-max rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-4 text-[#10150a]" style={{ background: p.color }}>{p.name}</span>
        </div>
      ))}
    </div>
  );
}

type Peer = { id: number; name: string; color: string; uid?: string; email?: string; image?: string };

/** Avatars of everyone in this note (you first). Click one → who they are, and jump to where their cursor is. */
function Presence({ me, peers }: { me: { id: string; name: string; email: string; image?: string | null }; peers: Peer[] }) {
  const others = [...new Map(peers.map((p) => [p.uid ?? p.name, p])).values()].filter((p) => p.uid !== me.id);
  const people = [{ uid: me.id, name: me.name, email: me.email, image: me.image, self: true }, ...others.map((p) => ({ uid: p.uid ?? p.name, name: p.name, email: p.email, image: p.image, self: false }))];
  const jump = (name: string) => {
    const el = [...document.querySelectorAll(".bn-collaboration-cursor__label")].find((e) => e.textContent?.trim() === name);
    el ? el.scrollIntoView({ behavior: "smooth", block: "center" }) : toast(`${name} hasn't placed a cursor yet`);
  };
  return (
    <div className="mr-1 flex -space-x-1.5">
      {people.slice(0, 4).map((p) => (
        <Popover key={p.uid}>
          <PopoverTrigger asChild><button aria-label={p.name} className="rounded-full transition-transform hover:z-10 hover:scale-110"><UserAvatar name={p.name} id={p.uid} image={p.image} size={26} /></button></PopoverTrigger>
          <PopoverContent align="end" className="w-64 space-y-3 p-3">
            <div className="flex items-center gap-3">
              <UserAvatar name={p.name} id={p.uid} image={p.image} size={40} className="ring-0" />
              <div className="min-w-0"><p className="truncate text-sm font-medium">{p.name}{p.self && " (you)"}</p>{p.email && <p className="truncate text-xs text-muted-foreground">{p.email}</p>}</div>
            </div>
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><span className="size-1.5 rounded-full bg-brand" />Online · in this note</p>
            {!p.self && <Button size="sm" variant="outline" className="w-full" onClick={() => jump(p.name)}>Go to their cursor</Button>}
          </PopoverContent>
        </Popover>
      ))}
      {people.length > 4 && <span className="grid size-[26px] place-items-center rounded-full bg-accent text-xs ring-2 ring-background">+{people.length - 4}</span>}
    </div>
  );
}

function DocView({ n }: { n: N }) {
  const ws = useWs();
  const ed = canEdit(n);
  const [h, setH] = useState<Handle | null>(null);
  const [synced, setSynced] = useState(false);
  useEffect(() => { // the editor mounts before the note arrives, so wait for the first sync
    if (!h) return setSynced(false);
    const on = () => setSynced(true);
    setSynced(h.provider.isSynced); h.provider.on("synced", on);
    return () => { h.provider.off("synced", on); };
  }, [h]);
  useEffect(() => { // a copied block link (…#blockId): scroll to that block and flash it
    if (!synced) return;
    const go = () => {
      const el = location.hash && document.querySelector(`.bn-editor [data-id="${CSS.escape(location.hash.slice(1))}"]`);
      if (!el) return;
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.animate([{ background: "color-mix(in srgb, var(--brand) 25%, transparent)" }, { background: "transparent" }], { duration: 1800 });
    };
    const t = setTimeout(go, 100); // the editor is unhidden on this same render
    addEventListener("hashchange", go);
    return () => { clearTimeout(t); removeEventListener("hashchange", go); };
  }, [synced]);
  const [peers, setPeers] = useState<Peer[]>([]);
  const [outline, setOutline] = useState<OItem[]>([]);
  const [words, setWords] = useState(0);
  const [hist, setHist] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { // broadcast my mouse pointer (relative to the note column) while it's over this page
    if (!h || !box.current) return;
    const el = box.current, aw = h.provider.awareness!;
    let last = 0, cx = 0, cy = 0;
    const send = () => { const r = el.getBoundingClientRect(); aw.setLocalStateField("pointer", { x: Math.round(Math.max(-60, Math.min(r.width + 60, cx - r.left))), y: Math.round(cy - r.top) }); };
    const move = (e: MouseEvent) => { cx = e.clientX; cy = e.clientY; const now = performance.now(); if (now - last > 40) { last = now; send(); } };
    const clear = () => aw.setLocalStateField("pointer", null);
    const scroll = () => cx | cy ? send() : undefined; // content moved under a still mouse
    document.addEventListener("mousemove", move); document.documentElement.addEventListener("mouseleave", clear); document.addEventListener("scroll", scroll, true); window.addEventListener("blur", clear);
    return () => { document.removeEventListener("mousemove", move); document.documentElement.removeEventListener("mouseleave", clear); document.removeEventListener("scroll", scroll, true); window.removeEventListener("blur", clear); clear(); };
  }, [h]);
  const unread = ws.inbox.some((m) => m.nodeId === n.id);
  useEffect(() => { if (unread) call("/api/inbox", "POST", { nodeId: n.id }).then(ws.refresh).catch(() => {}); }, [unread]); // eslint-disable-line
  useEffect(() => {
    if (!h) return;
    const upd = () => { setOutline(outlineOf(h.editor.document)); setWords(wordsIn(h.editor.document)); };
    upd();
    return h.editor.onChange(upd);
  }, [h]);

  useEffect(() => {
    if (!h) return;
    const { awareness } = h.provider;
    const sync = () => setPeers([...awareness!.getStates()].filter(([id, s]) => id !== awareness!.clientID && s.user).map(([id, s]) => ({ id, ...(s.user as Omit<Peer, "id">) })));
    awareness!.on("change", sync); sync();
    return () => { awareness!.off("change", sync); };
  }, [h]);

  const save = (blob: Blob, ext: string) => {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `${n.name || "Untitled"}.${ext}` });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const exportAs = async (kind: "pdf" | "md") => {
    if (!h) return;
    try {
      if (kind === "md") return save(new Blob([`# ${n.name}\n\n${outline.map((o) => `${"  ".repeat(o.level - 1)}- ${o.text}`).join("\n")}${outline.length ? "\n\n" : ""}` + (await h.editor.blocksToMarkdownLossy(flatten(h.editor.document, ws, true) as never))], { type: "text/markdown" }), "md");
      toast("Preparing PDF…");
      const { BlockNoteSchema } = await import("@blocknote/core");
      const { PDFExporter, typstDefaultSchemaMappings } = await import("@blocknote/xl-pdf-exporter");
      const title = { id: "title", type: "heading", props: { level: 1 }, content: [{ type: "text", text: n.name || "Untitled", styles: {} }], children: [] };
      const top = outline.length ? Math.min(...outline.map((o) => o.level)) : 1;
      const synopsis: object[] = [], stack: { level: number; children: object[] }[] = [{ level: top - 1, children: synopsis }];
      for (const o of outline) {
        while (stack[stack.length - 1].level >= o.level) stack.pop();
        const item = { id: "s" + o.id, type: "bulletListItem", props: {}, content: [{ type: "text", text: o.text, styles: {} }], children: [] as object[] };
        stack[stack.length - 1].children.push(item); stack.push({ level: o.level, children: item.children });
      }
      /* eslint-disable @typescript-eslint/no-explicit-any */
      const r = await new PDFExporter(BlockNoteSchema.create() as any, { ...typstDefaultSchemaMappings, blockMapping: { ...typstDefaultSchemaMappings.blockMapping, heading: (b: any, ex: any) => `#v(14pt)\n#[#show heading: set text(fill: black)\n#heading(level: ${b.props.level ?? 1}, outlined: true)[${ex.transformInlineContent(b.content).join("")}]]` } } as any).toPDF([title, ...synopsis, ...(flatten(h.editor.document, ws, false) as object[])] as any, { title: n.name || "Untitled", lang: "en" });
      /* eslint-enable @typescript-eslint/no-explicit-any */
      if (r.error) throw new Error(JSON.stringify(r.compileErrors));
      save(r.blob, "pdf");
    } catch (e) { console.error(e); toast.error("Export failed"); }
  };

  return (
    <motion.div {...fade}>
      <TopBar loading={!synced} right={<>
        <span className="mr-2 hidden shrink-0 text-xs text-muted-foreground md:inline">{words.toLocaleString()} {words === 1 ? "word" : "words"} · {Math.max(1, Math.round(words / 200))} min read</span>
        <Presence me={ws.user} peers={peers} />
        <Study key={n.id} id={n.id} />
        <ShareBtn n={n} onExport={exportAs} />
        <DropdownMenu>
          <DropdownMenuTrigger asChild><IconBtn label="More"><MoreHorizontal size={16} /></IconBtn></DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuItem onClick={() => ws.patch(n.id, { starred: !n.starred })}><Star size={16} className="mr-2" />{n.starred ? "Unstar" : "Star"}</DropdownMenuItem>
            {ed && h && <DropdownMenuItem onClick={() => setHist(true)}><History size={16} className="mr-2" />Version history</DropdownMenuItem>}
          </DropdownMenuContent>
        </DropdownMenu>
      </>}><Crumbs n={n} /></TopBar>
      {h && ed && <HistorySheet id={n.id} h={h} open={hist} onClose={() => setHist(false)} />}
      {ed && (h ? <DocToolbar editor={h.editor} editable /> : <div className="h-11 border-b" />)}
      <div ref={box} className="relative mx-auto max-w-[900px] px-4 pb-40 pt-6 sm:px-6 md:px-8 md:pt-8">
        {h && <Pointers h={h} />}
        <IconPicker n={n} ed={ed} />
        <Inline value={n.name} disabled={!ed} onSave={(name) => name.trim() && ws.patch(n.id, { name })} className="font-display font-medium tracking-tight text-foreground text-[32px] leading-10 md:text-[44px] md:leading-[52px]" placeholder="Untitled" selectIfDefault />
        <TagBar n={n} ed={ed} />
        {outline.length > 0 && (
          <nav aria-label="Outline" className="mt-4 space-y-1 border-l-2 border-brand/40 pl-4">
            {outline.map((o) => <button key={o.id} onClick={() => document.querySelector(`[data-id="${o.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "start" })} className={cn("block max-w-full truncate text-left text-sm text-muted-foreground transition-colors hover:text-brand", o.level === 2 && "pl-4", o.level === 3 && "pl-8")}>{o.text}</button>)}
          </nav>
        )}
        <div className="pt-6"><Editor docId={n.id} user={ws.user} readOnly={!ed} onReady={setH} /></div>
        <Backlinks id={n.id} />
      </div>
    </motion.div>
  );
}

export function HomeView() {
  const ws = useWs();
  const [tag, setTag] = useState<string | null>(null);
  const tags = [...new Set(ws.nodes.flatMap((n) => n.tags))].sort();
  const tagged = ws.nodes.filter((n) => !tag || n.tags.includes(tag));
  const starred = tagged.filter((n) => n.starred);
  const recent = tagged.filter((n) => n.type === "doc").sort(byRecent).slice(0, 8);
  const sharedWithMe = tagged.filter((n) => !n.parentId && n.role !== "owner");
  const h = new Date().getHours();
  const hello = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return (
    <motion.div {...fade}>
      <TopBar />
      <div className="mx-auto max-w-[620px] px-4 pb-24 pt-8 sm:px-6 md:px-0 md:pt-16">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-medium tracking-tight text-[32px] leading-10 md:text-[44px] md:leading-[52px]">{hello}</h1>
          <div className="flex shrink-0 flex-wrap gap-2"><Button variant="outline" onClick={() => ws.dialog({ kind: "import", id: "root" })}><Upload size={16} />Import</Button><Button variant="outline" onClick={() => ws.create("folder", null)}><FolderPlus size={16} />New folder</Button><Button onClick={() => ws.create("doc", null)}><FilePlus size={16} />New file</Button></div>
        </div>
        {ws.inbox.length > 0 && (
          <section className="mt-10"><div className="mb-2 flex items-center justify-between"><h2 className="text-sm font-normal text-muted-foreground">Mentions</h2><button className="text-xs text-muted-foreground hover:text-foreground" onClick={() => call("/api/inbox", "POST", {}).then(ws.refresh)}>Mark all read</button></div>
            <ul className="divide-y border-y">
              {ws.inbox.map((m) => (
                <li key={m.id}><Link href={`/app/${m.nodeId}`} className="flex items-center justify-between gap-4 py-3 transition-colors hover:text-brand">
                  <span className="min-w-0 truncate"><b className="font-medium">{m.from}</b> mentioned you in <span className="font-display">{ws.byId(m.nodeId)?.name}</span></span>
                  <span className="shrink-0 text-xs text-muted-foreground">{ago(m.createdAt)}</span>
                </Link></li>
              ))}
            </ul>
          </section>
        )}
        {tags.length > 0 && <div className="mt-8 flex flex-wrap gap-1.5">{tags.map((t) => <button key={t} onClick={() => setTag(tag === t ? null : t)} className={cn("rounded-full px-2.5 py-0.5 text-xs transition-colors", tag === t ? "bg-primary text-primary-foreground" : "bg-accent text-muted-foreground hover:text-foreground")}>#{t}</button>)}</div>}
        {!ws.ready && <div className="mt-10 space-y-3"><Skeleton className="h-4 w-20" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /><Skeleton className="h-16 w-full" /></div>}
        {([["Recent", recent], ["Starred", starred], ["Shared with me", sharedWithMe]] as const).map(([t, list]) => list.length > 0 && (
          <section key={t} className="mt-10"><h2 className="mb-2 text-sm font-normal text-muted-foreground">{t}</h2>
            <ul className="divide-y border-y">
              {list.map((n) => (
                <li key={n.id}><Link href={`/app/${n.id}`} className="flex items-center justify-between gap-4 py-4 transition-colors hover:text-brand">
                  <span className="flex min-w-0 items-center gap-3">{n.icon && <NodeIcon n={n} size={22} />}<span className="min-w-0"><span className="block truncate font-display text-xl leading-6">{n.name}</span><span className="mt-0.5 block truncate text-sm text-muted-foreground">{n.role !== "owner" ? (n.role === "editor" ? "Can edit" : "View only") + " · " : ""}{n.parentId ? ws.byId(n.parentId)?.name + " · " : ""}Edited {ago(n.updatedAt)}</span></span></span>
                  {n.shared && <Users size={16} className="shrink-0 text-muted-foreground/60" />}
                </Link></li>
              ))}
            </ul>
          </section>
        ))}
        {ws.ready && !ws.nodes.length && <p className="mt-16 text-muted-foreground">Your workspace is empty. Make a folder to organize things, or start with a note.</p>}
      </div>
    </motion.div>
  );
}

type T = { id: string; type: "folder" | "doc"; name: string; icon: string; deletedAt: string };

/** Deleted items stay here for 30 days; restore puts the whole tree back. */
export function TrashView() {
  const ws = useWs();
  const [items, setItems] = useState<T[] | null>(null);
  const load = () => call<T[]>("/api/trash").then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);
  const act = async (id: string, method: "POST" | "DELETE") => {
    try { await call(`/api/trash/${id}`, method); toast(method === "POST" ? "Restored" : "Deleted forever"); await Promise.all([load(), ws.refresh()]); } catch (e) { toast.error((e as Error).message); }
  };
  return (
    <motion.div {...fade}>
      <TopBar />
      <div className="mx-auto max-w-[620px] px-4 pb-24 pt-8 sm:px-6 md:px-0 md:pt-16">
        <h1 className="font-medium tracking-tight text-[32px] leading-10 md:text-[44px] md:leading-[52px]">Trash</h1>
        <p className="mt-2 text-sm text-muted-foreground">Items are deleted forever after 30 days.</p>
        {!items && <Skeleton className="mt-10 h-16 w-full" />}
        {items && !items.length && <p className="mt-10 text-muted-foreground">Trash is empty.</p>}
        {items && items.length > 0 && (
          <ul className="mt-10 divide-y border-y">
            {items.map((n) => (
              <li key={n.id} className="flex items-center gap-3 py-3">
                <span className="text-muted-foreground"><NodeIcon n={n} /></span>
                <span className="min-w-0 flex-1"><span className="block truncate">{n.name}</span><span className="text-xs text-muted-foreground">Deleted {ago(n.deletedAt)}</span></span>
                <IconBtn label="Restore" onClick={() => act(n.id, "POST")}><Undo2 size={16} /></IconBtn>
                <IconBtn label="Delete forever" className="hover:text-destructive" onClick={() => confirm(`Delete "${n.name}" forever?`) && act(n.id, "DELETE")}><Trash2 size={16} /></IconBtn>
              </li>
            ))}
          </ul>
        )}
      </div>
    </motion.div>
  );
}
