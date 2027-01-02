"use client";
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from "d3-force";
import { Folder, Minus, Plus, Scan } from "lucide-react";
import { Sora } from "next/font/google";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { collabUrl, linkNotes } from "@/lib/move-block";
import { cn } from "@/lib/utils";
import { byRecent, canEdit, NodeIcon, useWs, type N } from "./shell";
import { call, toast } from "./ui";

const sora = Sora({ subsets: ["latin"] });
const COLORS = ["var(--lens-1)", "var(--lens-2)", "var(--lens-3)", "var(--lens-4)"], LOOSE = "var(--brand)"; // one per top-level folder; LOOSE = no folder
const mix = (color: string, percent: number) => `color-mix(in srgb, ${color} ${percent}%, transparent)`;
const ROOT = "_root"; // ties the top folders and loose notes into one graph
type P = SimulationNodeDatum & { id: string; r: number; x: number; y: number };

/** Lens: every note as one graph (folders are hubs, [[links]] are solid lines) with the picked note opened in the middle. */
export function Lens() {
  const ws = useWs();
  const router = useRouter();
  const [picked, setSel] = useState<string | null>(null);
  const [trail, setTrail] = useState<string[]>([]);
  const [peek, setPeek] = useState<string | null>(null); // a folder shown in the side panel; the graph stays put
  const [open, setOpen] = useState(() => typeof window === "undefined" || window.innerWidth >= 1024);
  const [[w, h], setSize] = useState([0, 0]);
  const sidebar = useSidebar();
  const [mentions, setMentions] = useState<{ of: string; ids: string[] }>({ of: "", ids: [] });
  const [made, setMade] = useState<[string, string][]>([]); // just connected; the server saves them a moment later
  const box = useRef<HTMLDivElement>(null);
  const [pan, setView] = useState<{ x: number; y: number; z: number } | null>(null); // canvas pan and zoom; null = fit the graph
  const [moved, setMoved] = useState<Record<string, [number, number]>>({}); // notes dragged out of place
  const [dragging, setDragging] = useState<string | null>(null);
  const hand = useRef({ pts: new Map<number, { x: number; y: number }>(), node: null as string | null, travel: 0 });

  const docs = useMemo(() => ws.nodes.filter((n) => n.type === "doc").sort(byRecent), [ws.nodes]);
  const adj = useMemo(() => {
    const m = new Map<string, Set<string>>(docs.map((d) => [d.id, new Set()]));
    for (const [a, b] of [...ws.links, ...made]) if (a !== b && m.has(a) && m.has(b)) { m.get(a)!.add(b); m.get(b)!.add(a); }
    return m;
  }, [docs, ws.links, made]);
  // notes in the same folder count as neighbours too, so the view isn't empty before any [[links]] exist
  const siblings = (id: string) => { const p = ws.byId(id)?.parentId; return p ? docs.filter((d) => d.parentId === p && d.id !== id).map((d) => d.id) : []; };
  const weight = (id: string) => adj.get(id)!.size * 100 + siblings(id).length;
  // until something is picked, start on the most connected note
  const sel = (picked && adj.has(picked) ? ws.byId(picked) : [...docs].sort((a, b) => weight(b.id) - weight(a.id))[0]) as N | undefined;

  const path = (n: N) => { const out: N[] = []; for (let c = ws.byId(n.parentId ?? ""); c; c = ws.byId(c.parentId ?? "")) out.unshift(c); return out; };
  const folders = ws.nodes.filter((n) => n.type === "folder" && !n.parentId).sort((a, b) => a.name.localeCompare(b.name));
  const color = (n: N) => { const top = path(n)[0] ?? n; const i = folders.findIndex((f) => f.id === top?.id); return i < 0 ? LOOSE : COLORS[i % COLORS.length]; };

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize([e.contentRect.width, e.contentRect.height]));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!sel) return;
    // "Might belong together": notes whose text names this one
    if (sel.name.length < 4 || sel.name === "Untitled") return;
    call<{ id: string }[]>(`/api/search?q=${encodeURIComponent(sel.name)}`).then((r) => setMentions({ of: sel.id, ids: r.map((x) => x.id) })).catch(() => {});
  }, [sel?.id, sel?.name, sel?.updatedAt]); // eslint-disable-line

  useEffect(() => { // the design is full screen: fold the app sidebar while here, restore it on the way out
    const was = sidebar.open;
    sidebar.setOpen(false);
    return () => sidebar.setOpen(was);
  }, []); // eslint-disable-line

  const phone = w > 0 && w < 640;
  const aspect = h ? Math.round(Math.min(2, Math.max(0.5, w / h)) * 10) / 10 : 1;
  const graph = useMemo(() => {
    const hubs = new Set<string>(), seen = new Set<string>(), tree: [string, string][] = [];
    for (const d of docs) {
      const chain = [...path(d), d];
      chain.forEach((n, i) => {
        if (seen.has(n.id)) return;
        seen.add(n.id);
        if (n.type === "folder") hubs.add(n.id);
        tree.push([chain[i - 1]?.id ?? ROOT, n.id]);
      });
    }
    const links = docs.flatMap((d) => [...adj.get(d.id)!].filter((o) => d.id < o).map((o) => [d.id, o] as [string, string]));
    // force layout, run to rest up front; the picked note is pinned in the middle with room for its card
    const points = [ROOT, ...seen].map((id) => ({ id, r: id === sel?.id ? (phone ? 130 : 165) : hubs.has(id) || id === ROOT ? (phone ? 42 : 52) : phone ? 50 : 66, ...(id === sel?.id && { fx: 0, fy: 0 }) })) as P[];
    forceSimulation(points)
      .force("link", forceLink<P, { source: string | P; target: string | P }>([...tree, ...links].map(([source, target]) => ({ source, target }))).id((p) => p.id).distance(phone ? 90 : 140).strength(0.5))
      .force("charge", forceManyBody().strength(phone ? -380 : -650))
      .force("collide", forceCollide<P>((p) => p.r).iterations(3))
      .force("x", forceX(0).strength(0.04))
      .force("y", forceY(0).strength(0.04 * aspect * aspect))
      .stop()
      .tick(300);
    return { points, tree, links };
  }, [ws.nodes, adj, sel?.id, phone, aspect]); // eslint-disable-line

  const cx = w / 2, cy = h / 2;
  // zoomed out far enough to see everything, but never so far that labels stop being readable
  const span = (axis: "x" | "y") => [Math.min(0, ...graph.points.map((p) => p[axis])) - 55, Math.max(0, ...graph.points.map((p) => p[axis])) + 55];
  const [left, right] = span("x"), [top, bottom] = span("y");
  const f = w ? Math.min(1, Math.max(phone ? 0.7 : 0.9, Math.min(w / (right - left), (h - 60) / (bottom - top)))) : 1;
  // centre the whole graph; on an axis where it can't fit, stay with the picked note without leaving blank space
  const mid = (lo: number, hi: number, half: number) => (hi - lo <= half * 2 ? (lo + hi) / 2 : Math.min(hi - half, Math.max(lo + half, 0)));
  const fit = { z: f, x: cx - f * (cx + mid(left, right, cx / f)), y: cy - f * (cy + mid(top, bottom, cy / f)) };
  const view = pan ?? fit;

  const reset = () => { setView(null); setMoved({}); };
  // zoom keeping the point under the cursor (or between the fingers) still
  const zoomAt = (by: number, px: number, py: number) => setView((old) => {
    const v = old ?? fit, z = Math.min(2.5, Math.max(0.35, v.z * by)), r = z / v.z;
    return { z, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
  });
  const local = (x: number, y: number) => { const r = box.current!.getBoundingClientRect(); return [x - r.left, y - r.top] as const; };
  useEffect(() => {
    const el = box.current!;
    const wheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(Math.exp(-e.deltaY * 0.0015), ...local(e.clientX, e.clientY)); };
    el.addEventListener("wheel", wheel, { passive: false }); // React's own wheel listener can't stop the page scrolling
    return () => el.removeEventListener("wheel", wheel);
  }); // every render, so zoomAt sees the current fit

  const slide = (dx: number, dy: number) => setView((v) => { const at = v ?? fit; return { ...at, x: at.x + dx, y: at.y + dy }; });
  const down = (e: React.PointerEvent) => {
    const g = hand.current, target = e.target as Element;
    if (g.pts.size === 0) g.travel = 0;
    if (target.closest("[data-hud]")) return;
    g.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    g.node = g.pts.size === 1 ? target.closest<HTMLElement>("[data-node]")?.dataset.node ?? null : null;
  };
  const move = (e: React.PointerEvent) => {
    const g = hand.current, was = g.pts.get(e.pointerId);
    if (!was || (e.pointerType === "mouse" && !e.buttons)) return void g.pts.delete(e.pointerId);
    const now = { x: e.clientX, y: e.clientY };
    const other = [...g.pts].find(([id]) => id !== e.pointerId)?.[1];
    g.pts.set(e.pointerId, now);
    const dx = now.x - was.x, dy = now.y - was.y;
    if (other) { // two fingers: pinch to zoom, move together to pan
      g.travel = 99;
      slide(dx / 2, dy / 2);
      zoomAt(Math.hypot(now.x - other.x, now.y - other.y) / (Math.hypot(was.x - other.x, was.y - other.y) || 1), ...local((now.x + other.x) / 2, (now.y + other.y) / 2));
      return;
    }
    g.travel += Math.abs(dx) + Math.abs(dy);
    if (g.travel < 5) return; // still a click
    e.currentTarget.setPointerCapture(e.pointerId);
    const node = g.node;
    if (!node) return slide(dx, dy);
    setDragging(node);
    setMoved((m) => ({ ...m, [node]: [(m[node]?.[0] ?? 0) + dx / view.z, (m[node]?.[1] ?? 0) + dy / view.z] }));
  };
  const up = (e: React.PointerEvent) => { hand.current.pts.delete(e.pointerId); setDragging(null); };
  const dragged = (e: React.MouseEvent) => { if (e.detail && hand.current.travel >= 5) { e.stopPropagation(); e.preventDefault(); } };

  const go = (id: string) => {
    setOpen(true);
    setPeek(null);
    if (!sel || id === sel.id) return;
    setTrail((t) => [...t, sel.id].slice(-4));
    setSel(id);
    reset();
  };
  const back = () => { setPeek(null); setSel(trail[trail.length - 1]); setTrail((t) => t.slice(0, -1)); reset(); };

  const pos = new Map(graph.points.map((p) => [p.id, { x: cx + p.x + (moved[p.id]?.[0] ?? 0), y: cy + p.y + (moved[p.id]?.[1] ?? 0) }]));
  const near = new Set(sel ? [...adj.get(sel.id)!, ...siblings(sel.id)] : []);
  const home = sel?.parentId; // pulses run out of the picked note, then through its folder to its neighbours
  // each edge starts at the end its pulse runs from
  const edges = [
    ...graph.tree.map(([a, b]) => (b === sel?.id ? { a: b, b: a, link: false, hot: true } : { a, b, link: false, hot: a === sel?.id || (a === home && near.has(b)) })),
    ...graph.links.map(([a, b]) => (b === sel?.id ? { a: b, b: a, link: true, hot: true } : { a, b, link: true, hot: a === sel?.id })),
  ];
  const tint = (id: string) => (id === ROOT ? "var(--muted-foreground)" : color(ws.byId(id)!));
  const linked = sel ? [...adj.get(sel.id)!].map((i) => ws.byId(i)!).filter(Boolean) : [];
  const nearby = sel ? siblings(sel.id).filter((i) => !adj.get(sel.id)!.has(i)).map((i) => ws.byId(i)!).slice(0, 8) : [];
  const suggested = sel && mentions.of === sel.id ? mentions.ids.filter((i) => i !== sel.id && !adj.get(sel.id)!.has(i)).map((i) => ws.byId(i)).filter((n): n is N => !!n && n.type === "doc" && canEdit(n)).slice(0, 3) : [];
  const connect = async (from: N) => {
    try {
      await linkNotes(collabUrl(), from.id, { id: sel!.id, name: sel!.name });
      setMade((m) => [...m, [from.id, sel!.id]]);
      toast(`Linked from “${from.name}”`);
    } catch { toast.error("Couldn't connect these notes"); }
  };
  const folder = peek ? ws.byId(peek) : undefined;
  const shown = folder ?? sel;
  const inside = folder ? ws.nodes.filter((n) => n.parentId === folder.id).sort(byRecent) : [];
  const look = (id: string) => { setPeek(id); setOpen(true); };
  const links = (id: string) => `${adj.get(id)!.size} link${adj.get(id)!.size === 1 ? "" : "s"}`;

  const pill = "rounded-full border border-input transition-colors hover:bg-foreground/5";
  const pop = "animate-in fade-in zoom-in-75 duration-300";
  return (
    <div className={cn(sora.className, "relative flex h-full min-h-[480px] bg-background text-sm text-foreground")}>
      <div
        ref={box}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={dragged}
        className="relative min-w-0 flex-1 cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing"
        style={{ backgroundImage: "radial-gradient(color-mix(in srgb, var(--foreground) 9%, transparent) 1px, transparent 1px)", backgroundSize: `${28 * view.z}px ${28 * view.z}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
      >
        <div className="absolute inset-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.z})` }}>
        <svg className="absolute inset-0 size-full overflow-visible" aria-hidden>
          <g key={sel?.id} className="animate-in fade-in duration-700">
            {w > 0 && edges.map(({ a, b, link, hot }) => {
              const A = pos.get(a)!, B = pos.get(b)!;
              const d = `M${A.x} ${A.y} Q${(A.x + B.x) / 2 + (B.y - A.y) * 0.08} ${(A.y + B.y) / 2 - (B.x - A.x) * 0.08} ${B.x} ${B.y}`;
              return (
                <g key={`${a}-${b}-${link}`}>
                  <linearGradient id={`e-${a}-${b}-${link}`} gradientUnits="userSpaceOnUse" x1={A.x} y1={A.y} x2={B.x} y2={B.y}><stop offset="0" style={{ stopColor: tint(a) }} /><stop offset="1" style={{ stopColor: tint(b) }} /></linearGradient>
                  <path d={d} fill="none" stroke={`url(#e-${a}-${b}-${link})`} strokeWidth={hot ? 2.5 : link ? 1.8 : 1.3} strokeDasharray={link ? undefined : "3 5"} opacity={hot || link ? 0.8 : 0.45} />
                  {/* a bright dash that runs out of the active note */}
                  {hot && <path d={d} fill="none" className="lens-pulse" style={{ stroke: tint(sel!.id), color: tint(sel!.id) }} />}
                </g>
              );
            })}
          </g>
        </svg>

          {w > 0 && graph.points.map((p) => {
            const n = ws.byId(p.id), at = pos.get(p.id)!;
            if (!n && p.id !== ROOT) return null;
            const c = tint(p.id), focus = p.id === sel?.id, hub = !n || n.type === "folder", close = near.has(p.id), name = n ? n.name || "Untitled" : "All notes";
            return (
              <div key={p.id} data-node={p.id} className={cn("absolute left-0 top-0 flex size-0 items-center justify-center transition-transform duration-500 ease-out motion-reduce:transition-none", dragging === p.id && "!transition-none", focus && "z-10")} style={{ transform: `translate(${at.x}px, ${at.y}px) scale(${focus && phone ? 0.85 : 1})` }}>
                {focus && n ? (
                  <div key="focus" className={cn(pop, "w-[270px] shrink-0 rounded-[26px] bg-card p-5")} style={{ border: `1.5px solid ${c}`, boxShadow: `0 0 0 7px ${mix(c, 13)}, 0 24px 70px ${mix(c, 25)}` }}>
                    <span className="flex items-center gap-2.5"><span className="grid size-[38px] place-items-center rounded-xl text-background" style={{ background: c }}><NodeIcon n={n} size={20} /></span><span className="text-xs text-muted-foreground">{links(n.id)}</span></span>
                    <h2 className={cn(sora.className, "mb-1.5 mt-3.5 line-clamp-2 text-[21px] font-semibold leading-7")}>{name}</h2>
                    <button onClick={() => router.push(`/app/${n.id}`)} className="mt-3.5 block w-full rounded-full p-2.5 text-center font-semibold text-background transition-[filter] hover:brightness-110" style={{ background: c }}>Open</button>
                  </div>
                ) : (
                  // the circle sits on the point, so lines meet its centre; the label hangs below
                  <button key="dot" onClick={() => (hub ? n && look(n.id) : go(p.id))} title={name} aria-label={name} className={cn(pop, "group relative shrink-0")}>
                    <span
                      className={cn("grid place-items-center rounded-full bg-card transition-transform group-hover:scale-125", !n ? "size-4" : hub ? "size-8" : close ? "size-11" : "size-9")}
                      style={{ border: `${close ? 2 : 1.5}px solid ${c}`, color: c, background: hub ? `color-mix(in srgb, ${c} 22%, var(--card))` : undefined, boxShadow: close || p.id === peek ? `0 0 0 4px ${mix(c, 14)}, 0 0 22px ${mix(c, 45)}` : `0 0 14px ${mix(c, 22)}` }}
                    >
                      {n && (hub ? <Folder size={15} /> : <NodeIcon n={n} size={close ? 19 : 16} />)}
                    </span>
                    {n && <span className={cn("absolute left-1/2 top-full mt-1 max-w-[100px] -translate-x-1/2 truncate text-[11px]", hub ? "font-semibold" : close ? "text-foreground" : "text-foreground/65")} style={hub ? { color: c } : undefined}>{name}</span>}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div data-hud className="absolute bottom-4 right-4 flex gap-1.5 sm:bottom-14 sm:flex-col">
          {([["Zoom in", Plus, () => zoomAt(1.25, w / 2, h / 2)], ["Zoom out", Minus, () => zoomAt(0.8, w / 2, h / 2)], ["Reset view", Scan, reset]] as const).map(([label, Icon, act]) => (
            <button key={label} aria-label={label} title={label} onClick={act} className={cn(pill, "grid size-9 place-items-center bg-card")}><Icon size={16} /></button>
          ))}
        </div>

        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-28 bg-gradient-to-b from-background via-background/80 to-transparent sm:hidden" />
        <div data-hud className="absolute z-20 left-4 top-4 sm:left-7 sm:top-[22px]">
          <div className="flex items-center gap-2"><SidebarTrigger className="-ml-1 size-8 text-muted-foreground" /><h1 className={cn(sora.className, "text-2xl font-semibold")}>Lens</h1></div>
          {sel && <p className="mt-1 max-w-[52vw] truncate text-xs text-muted-foreground lg:max-w-sm">{[...trail.map((i) => ws.byId(i)?.name), sel.name].filter(Boolean).join("  ›  ")}</p>}
          {trail.length > 0 && <button className={cn(pill, "mt-2.5 min-h-9 px-4")} onClick={back}>Back</button>}
        </div>
        {sel && !open && <button data-hud className={cn(pill, "absolute z-20 right-6 top-[22px] min-h-[38px] px-[18px]")} onClick={() => setOpen(true)}>Details</button>}
        {ws.ready && !docs.length && <div className="absolute inset-0 grid place-items-center px-6 text-center text-muted-foreground">Nothing to show yet. Write a note, then link notes by typing [[ in the editor.</div>}
      </div>

      {shown && open && (
        <aside aria-label="Details" className="flex w-[310px] shrink-0 flex-col gap-3 overflow-y-auto border-l border-border bg-card p-[22px] max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:max-w-[85vw]">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-full" style={{ background: color(shown) }} />
            <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{path(shown).map((f) => f.name).join(" / ") || (folder ? "Folder" : "No folder")}</span>
            <button onClick={() => setOpen(false)} aria-label="Close details" className={cn(pill, "grid size-8 place-items-center")}>×</button>
          </div>
          <h2 className={cn(sora.className, "text-[22px] font-semibold leading-7")}>{shown.name || "Untitled"}</h2>
          <p className="text-xs text-muted-foreground">Edited {new Date(shown.updatedAt).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</p>
          <button onClick={() => router.push(`/app/${shown.id}`)} className="shrink-0 rounded-full bg-primary p-[11px] text-center font-semibold text-primary-foreground transition-[filter] hover:brightness-110">{folder ? "Open folder" : "Open note"}</button>
          {folder ? <>
            <p className="mt-2 font-semibold">Inside · {inside.length}</p>
            <ul>{inside.map((n) => <li key={n.id}><button onClick={() => (n.type === "folder" ? look(n.id) : go(n.id))} className="flex min-h-[34px] w-full items-center gap-2.5 rounded-md text-left hover:bg-foreground/5"><span className="shrink-0" style={{ color: color(n) }}>{n.type === "folder" ? <Folder size={15} /> : <NodeIcon n={n} size={15} />}</span><span className="truncate">{n.name || "Untitled"}</span></button></li>)}</ul>
          </> : sel && <>
          <p className="mt-2 font-semibold">Connected · {linked.length}</p>
          {linked.length ? <ul>{linked.map((n) => <li key={n.id}><button onClick={() => go(n.id)} className="flex min-h-[34px] w-full items-center gap-2.5 rounded-md text-left hover:bg-foreground/5"><span className="size-2 shrink-0 rounded-full" style={{ background: color(n) }} /><span className="truncate">{n.name || "Untitled"}</span></button></li>)}</ul>
            : <p className="text-xs text-muted-foreground">No links yet. Type [[ inside a note to connect it.</p>}
          {nearby.length > 0 && <>
            <p className="mt-2 font-semibold">Same folder · {nearby.length}</p>
            <ul>{nearby.map((n) => <li key={n.id}><button onClick={() => go(n.id)} className="flex min-h-[34px] w-full items-center gap-2.5 rounded-md text-left hover:bg-foreground/5"><span className="size-2 shrink-0 rounded-full border" style={{ borderColor: color(n) }} /><span className="truncate">{n.name || "Untitled"}</span></button></li>)}</ul>
          </>}
          {suggested.length > 0 && <>
            <p className="font-semibold text-brand">Might belong together</p>
            {suggested.map((n) => (
              <div key={n.id} className="flex items-center gap-2.5 rounded-2xl border border-dashed border-brand/40 p-3">
                <span className="min-w-0 flex-1"><span className="block truncate">{n.name || "Untitled"}</span><span className="block truncate text-[11px] text-muted-foreground">Mentions {sel.name}</span></span>
                <button onClick={() => connect(n)} className="rounded-full bg-brand/10 px-[13px] py-[7px] font-medium text-brand hover:bg-brand/20">Connect</button>
              </div>
            ))}
          </>}
          </>}
        </aside>
      )}
    </div>
  );
}
