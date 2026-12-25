"use client";
import Link from "next/link";
import { useParams, usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronRight, FilePlus, FileText, Folder, FolderInput, FolderOpen, FolderPlus, LogOut, Monitor, MoreHorizontal, Moon, Pencil, Plus, Share2, Star, Sun, Trash2, Upload, Users } from "lucide-react";
import { useTheme } from "next-themes";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarInset, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, useSidebar } from "@/components/ui/sidebar";
import { Kbd } from "@/components/ui/kbd";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { signOut } from "@/lib/auth-client";
import { IconBtn, UserAvatar, call, toast } from "./ui";
import { DeleteDialog, DetailsDialog, ImportDialog, MoveDialog, Palette, ShareDialog } from "./dialogs";

export type N = { id: string; type: "folder" | "doc"; name: string; description: string; parentId: string | null; role: "owner" | "editor" | "viewer"; starred: boolean; tags: string[]; icon: string; shared: boolean; updatedAt: string; createdAt: string };
export type Mention = { id: string; nodeId: string; from: string; createdAt: string };
export type U = { id: string; name: string; email: string; image?: string | null };
type Dlg = { kind: "share" | "details" | "delete" | "move" | "import"; id: string } | null; // import: id is a folder id, or "root"

type Ctx = {
  user: U; nodes: N[]; links: [string, string][]; inbox: Mention[]; ready: boolean; byId: (id: string) => N | undefined; kids: (id: string | null) => N[];
  create: (type: "folder" | "doc", parentId: string | null) => Promise<void>;
  patch: (id: string, p: Partial<Pick<N, "name" | "description" | "starred" | "tags" | "icon">> & { parentId?: string | null }) => Promise<void>;
  dialog: (d: Dlg) => void; palette: () => void; refresh: () => Promise<void>;
};
const C = createContext<Ctx>(null!);
export const useWs = () => useContext(C);
/** The note's emoji if it has one, else the default file/folder glyph. */
export function NodeIcon({ n, size = 16, open }: { n: Pick<N, "type" | "icon">; size?: number; open?: boolean }) {
  if (n.icon) return <span className="grid shrink-0 place-items-center leading-none" style={{ width: size, height: size, fontSize: size * 0.9 }}>{n.icon}</span>;
  return n.type === "doc" ? <FileText size={size} /> : open ? <FolderOpen size={size} /> : <Folder size={size} />;
}
export const canEdit = (n?: N) => n?.role !== "viewer";

const byRecent = (a: N, b: N) => +new Date(b.updatedAt) - +new Date(a.updatedAt);
// oldest first, files and folders mixed (each only listed inside its own parent)
const byName = (a: N, b: N) => +new Date(a.createdAt) - +new Date(b.createdAt);
export { byRecent };

export function Shell({ user, children }: { user: U; children: ReactNode }) {
  const router = useRouter();
  const [nodes, setNodes] = useState<N[]>([]);
  const [links, setLinks] = useState<[string, string][]>([]);
  const [inbox, setInbox] = useState<Mention[]>([]);
  const [ready, setReady] = useState(false);
  const [dlg, dialog] = useState<Dlg>(null);
  const [pal, setPal] = useState(false);

  const refresh = useCallback(async () => {
    try { const r = await call<{ nodes: N[]; links: [string, string][]; inbox: Mention[] }>("/api/nodes"); setNodes(r.nodes); setLinks(r.links); setInbox(r.inbox); setReady(true); } catch {}
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 5000);
    const v = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", v);
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key === "k") { e.preventDefault(); setPal((p) => !p); } };
    addEventListener("keydown", k);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); removeEventListener("keydown", k); };
  }, [refresh]);

  const map = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const ctx: Ctx = useMemo(() => ({
    user, nodes, links, inbox, ready, byId: (id) => map.get(id),
    kids: (id) => nodes.filter((n) => n.parentId === id).sort(byName),
    async create(type, parentId) {
      try {
        const { id } = await call<{ id: string }>("/api/nodes", "POST", { type, parentId });
        await refresh();
        router.push(`/app/${id}`);
      } catch (e) { toast.error((e as Error).message); }
    },
    async patch(id, p) {
      setNodes((ns) => ns.map((n) => (n.id === id ? { ...n, ...p } as N : n)));
      try { await call(`/api/nodes/${id}`, "PATCH", p); } catch (e) { toast.error((e as Error).message); }
      await refresh();
    },
    dialog, palette: () => setPal(true), refresh,
  }), [user, nodes, links, inbox, ready, map, refresh, router]);

  return (
    <C.Provider value={ctx}>
      <SidebarProvider className="h-svh" style={{ "--sidebar-width": "17rem" } as React.CSSProperties}>
        <AppSidebar />
        <SidebarInset className="min-w-0 overflow-hidden">
          <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
        </SidebarInset>
      </SidebarProvider>
      <ShareDialog id={dlg?.kind === "share" ? dlg.id : null} />
      <DetailsDialog id={dlg?.kind === "details" ? dlg.id : null} />
      <MoveDialog id={dlg?.kind === "move" ? dlg.id : null} />
      <DeleteDialog id={dlg?.kind === "delete" ? dlg.id : null} />
      <ImportDialog id={dlg?.kind === "import" ? dlg.id : null} />
      <Palette open={pal} onClose={() => setPal(false)} />
    </C.Provider>
  );
}

function AppSidebar() {
  const ws = useWs();
  const { user, nodes, ready } = ws;
  const params = useParams<{ id?: string }>();
  const path = usePathname();
  const { setOpenMobile } = useSidebar();
  const roots = nodes.filter((n) => !n.parentId).sort(byName);
  const mine = roots.filter((n) => n.role === "owner");
  const shared = roots.filter((n) => n.role !== "owner");
  const starred = nodes.filter((n) => n.starred).sort(byName);

  const dropTo = (parentId: string | null) => async (e: React.DragEvent) => {
    e.preventDefault(); e.stopPropagation();
    const id = e.dataTransfer.getData("text/node");
    if (id && ws.byId(id)?.parentId !== parentId && id !== parentId) { await ws.patch(id, { parentId }); toast("Moved"); }
  };
  const [over, setOver] = useState(false);

  return (
    <Sidebar onClick={(e) => (e.target as HTMLElement).closest("a") && setOpenMobile(false)}>
      <SidebarHeader className="gap-3 px-4 pb-1 pt-4">
        <div className="flex h-8 items-center justify-between">
          <Link href="/app" className="font-display text-xl font-semibold tracking-tight">Grove</Link>
          <IconBtn label="New note" className="size-7" onClick={() => ws.create("doc", null)}><Plus /></IconBtn>
        </div>
        <SidebarMenu className="gap-0.5">
          <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/app"} className="h-8 text-muted-foreground data-[active=true]:bg-transparent data-[active=true]:text-foreground"><Link href="/app"><span className="flex-1">Home</span>{ws.inbox.length > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-xs font-medium text-background">{ws.inbox.length}</span>}</Link></SidebarMenuButton></SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton onClick={() => { setOpenMobile(false); ws.palette(); }} className="h-8 text-muted-foreground"><span className="flex-1">Search</span><Kbd className="[@media(hover:none)]:hidden">Ctrl K</Kbd></SidebarMenuButton></SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/app/graph"} className="h-8 text-muted-foreground data-[active=true]:bg-transparent data-[active=true]:text-foreground"><Link href="/app/graph">Graph</Link></SidebarMenuButton></SidebarMenuItem>
          <SidebarMenuItem><SidebarMenuButton asChild isActive={path === "/app/trash"} className="h-8 text-muted-foreground data-[active=true]:bg-transparent data-[active=true]:text-foreground"><Link href="/app/trash">Trash</Link></SidebarMenuButton></SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent className="gap-0 px-2 pb-2">
        {starred.length > 0 && (
          <SidebarGroup className="px-2 py-2">
            <SidebarGroupLabel className="h-6 px-2 text-xs font-normal text-muted-foreground">Starred</SidebarGroupLabel>
            <SidebarGroupContent><SidebarMenu className="gap-0.5">
              {starred.map((n) => <SidebarMenuItem key={n.id}><SidebarMenuButton asChild isActive={params.id === n.id} className="h-8 text-muted-foreground data-[active=true]:text-foreground"><Link href={`/app/${n.id}`}><NodeIcon n={n} /><span>{n.name}</span></Link></SidebarMenuButton></SidebarMenuItem>)}
            </SidebarMenu></SidebarGroupContent>
          </SidebarGroup>
        )}
        <SidebarGroup onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { setOver(false); dropTo(null)(e); }} className={cn("rounded-lg px-2 py-2 transition-colors", over && "bg-brand/10")}>
          <div className="flex h-6 items-center justify-between pl-2 pr-0.5">
            <span className="text-xs text-muted-foreground">Workspace</span>
            <span className="flex"><IconBtn label="Import notes" className="size-6 pointer-coarse:size-8" onClick={() => ws.dialog({ kind: "import", id: "root" })}><Upload /></IconBtn><IconBtn label="New folder" className="size-6 pointer-coarse:size-8" onClick={() => ws.create("folder", null)}><FolderPlus /></IconBtn></span>
          </div>
          <SidebarGroupContent className="mt-1">
            {!ready ? <div className="space-y-1 px-1"><Skeleton className="h-8" /><Skeleton className="h-8 w-4/5" /></div> : (
              <div className="space-y-0.5">
                {mine.map((n) => <Row key={n.id} n={n} depth={0} dropTo={dropTo} />)}
                {!mine.length && <p className="px-2 py-1 text-sm text-muted-foreground">Nothing yet</p>}
              </div>
            )}
          </SidebarGroupContent>
        </SidebarGroup>
        {shared.length > 0 && (
          <SidebarGroup className="px-2 py-2">
            <SidebarGroupLabel className="h-6 px-2 text-xs font-normal text-muted-foreground">Shared with me</SidebarGroupLabel>
            <SidebarGroupContent><div className="space-y-0.5">{shared.map((n) => <Row key={n.id} n={n} depth={0} dropTo={dropTo} />)}</div></SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton className="h-12 gap-3">
              <UserAvatar name={user.name} id={user.id} image={user.image} size={28} className="ring-0" />
              <span className="min-w-0 flex-1 text-left"><span className="block truncate text-sm leading-4">{user.name}</span><span className="block truncate text-xs leading-4 text-muted-foreground">{user.email}</span></span>
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-56">
            <div className="px-2 py-1.5 text-xs text-muted-foreground">{user.email}</div>
            <DropdownMenuSeparator />
            <ThemeToggle />
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={async () => { await signOut(); location.href = "/sign-in"; }}><LogOut size={16} className="mr-2" />Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarFooter>
    </Sidebar>
  );
}

function ThemeToggle() {
  const { theme = "system", setTheme } = useTheme();
  return (
    <div className="flex gap-1 p-1" role="radiogroup" aria-label="Theme">
      {([["light", Sun, "Light"], ["dark", Moon, "Dark"], ["system", Monitor, "System"]] as const).map(([v, Icon, label]) => (
        <button key={v} role="radio" aria-checked={theme === v} onClick={() => setTheme(v)} className={cn("flex h-8 flex-1 items-center justify-center gap-1.5 rounded-md text-xs text-muted-foreground transition-colors hover:text-foreground", theme === v && "bg-primary text-primary-foreground hover:text-primary-foreground")}><Icon size={14} />{label}</button>
      ))}
    </div>
  );
}

function Row({ n, depth, dropTo }: { n: N; depth: number; dropTo: (p: string | null) => (e: React.DragEvent) => void }) {
  const ws = useWs();
  const { id: active } = useParams<{ id?: string }>();
  const [exp, setExp] = useState(false);
  const [edit, setEdit] = useState(false);
  const [over, setOver] = useState(false);
  const kids = ws.kids(n.id);
  const isActive = active === n.id;
  const ed = canEdit(n);
  const isFolder = n.type === "folder";
  useEffect(() => { if (localStorage.getItem("open:" + n.id)) setExp(true); }, [n.id]);
  useEffect(() => { for (let c = ws.byId(active ?? "")?.parentId; c; c = ws.byId(c)?.parentId) if (c === n.id) setExp(true); }, [active, n.id, ws]);
  const toggle = (v: boolean) => { setExp(v); v ? localStorage.setItem("open:" + n.id, "1") : localStorage.removeItem("open:" + n.id); };

  return (
    <Collapsible open={isFolder && exp} onOpenChange={toggle}>
      <div
        draggable={!edit} onDragStart={(e) => e.dataTransfer.setData("text/node", n.id)}
        onDragOver={isFolder ? (e) => { e.preventDefault(); e.stopPropagation(); setOver(true); } : undefined}
        onDragLeave={() => setOver(false)}
        onDrop={isFolder ? (e) => { setOver(false); toggle(true); dropTo(n.id)(e); } : undefined}
        className={cn("group/row relative flex h-8 items-center rounded-lg pr-1 text-sm transition-colors hover:bg-sidebar-accent", isActive && "bg-sidebar-accent", over && "bg-brand/20")} style={{ paddingLeft: 4 + depth * 16 }}>
        <button className="grid size-6 shrink-0 place-items-center text-muted-foreground" onClick={() => isFolder && toggle(!exp)} tabIndex={-1} aria-label={exp ? "Collapse" : "Expand"}>
          {isFolder && <ChevronRight size={16} className={cn("transition-transform duration-150", exp && "rotate-90")} />}
        </button>
        <Link href={`/app/${n.id}`} onClick={() => isFolder && toggle(true)} className={cn("flex min-w-0 flex-1 items-center gap-2", isActive ? "text-foreground" : "text-muted-foreground group-hover/row:text-foreground")} onDoubleClick={(e) => { if (ed) { e.preventDefault(); setEdit(true); } }}>
          <span className="shrink-0"><NodeIcon n={n} open={exp} /></span>
          {edit ? (
            <input autoFocus defaultValue={n.name} className="min-w-0 flex-1 rounded bg-background px-1 text-foreground outline outline-1 outline-brand" onFocus={(e) => e.target.select()} onClick={(e) => e.preventDefault()}
              onBlur={(e) => { setEdit(false); e.target.value.trim() && e.target.value !== n.name && ws.patch(n.id, { name: e.target.value }); }}
              onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { e.currentTarget.value = n.name; e.currentTarget.blur(); } }} />
          ) : <span className="truncate">{n.name}</span>}
          {n.shared && !edit && <Users size={16} className="shrink-0 text-muted-foreground/60" />}
        </Link>
        <div className="flex items-center opacity-0 transition-opacity focus-within:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100">
          {isFolder && ed && <IconBtn label="New note inside" className="size-6 pointer-coarse:size-8" onClick={() => { toggle(true); ws.create("doc", n.id); }}><FilePlus size={16} /></IconBtn>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><IconBtn label="More" className="size-6 pointer-coarse:size-8"><MoreHorizontal size={16} /></IconBtn></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              {ed && <DropdownMenuItem onClick={() => setEdit(true)}><Pencil size={16} className="mr-2" />Rename</DropdownMenuItem>}
              {ed && <DropdownMenuItem onClick={() => ws.dialog({ kind: "details", id: n.id })}><Folder size={16} className="mr-2" />Edit details</DropdownMenuItem>}
              {isFolder && ed && <DropdownMenuItem onClick={() => { toggle(true); ws.create("doc", n.id); }}><FilePlus size={16} className="mr-2" />New note</DropdownMenuItem>}
              {isFolder && ed && <DropdownMenuItem onClick={() => { toggle(true); ws.create("folder", n.id); }}><FolderPlus size={16} className="mr-2" />New folder</DropdownMenuItem>}
              {isFolder && ed && <DropdownMenuItem onClick={() => ws.dialog({ kind: "import", id: n.id })}><Upload size={16} className="mr-2" />Import here…</DropdownMenuItem>}
              {ed && <DropdownMenuItem onClick={() => ws.dialog({ kind: "move", id: n.id })}><FolderInput size={16} className="mr-2" />Move to…</DropdownMenuItem>}
              <DropdownMenuItem onClick={() => ws.patch(n.id, { starred: !n.starred })}><Star size={16} className="mr-2" />{n.starred ? "Unstar" : "Star"}</DropdownMenuItem>
              {n.role === "owner" && <DropdownMenuItem onClick={() => ws.dialog({ kind: "share", id: n.id })}><Share2 size={16} className="mr-2" />Share & permissions</DropdownMenuItem>}
              {ed && <><DropdownMenuSeparator /><DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => ws.dialog({ kind: "delete", id: n.id })}><Trash2 size={16} className="mr-2" />{n.role !== "owner" && n.parentId === null ? "Leave" : "Delete"}</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {isFolder && (
        <CollapsibleContent className="overflow-hidden data-[state=closed]:animate-collapsible-up data-[state=open]:animate-collapsible-down">
          {kids.length ? kids.map((k) => <Row key={k.id} n={k} depth={depth + 1} dropTo={dropTo} />) : <div className="h-6 text-xs leading-6 text-muted-foreground/60" style={{ paddingLeft: 40 + depth * 16 }}>Empty</div>}
        </CollapsibleContent>
      )}
    </Collapsible>
  );
}
