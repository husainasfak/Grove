"use client";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { forceCenter, forceCollide, forceLink, forceManyBody, forceSimulation, type Simulation, type SimulationLinkDatum, type SimulationNodeDatum } from "d3-force";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, Scan } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { useWs } from "./shell";
import { colorOf } from "./ui";

type GN = SimulationNodeDatum & { id: string; name: string; folder: boolean; deg: number; color: string };
type GL = SimulationLinkDatum<GN> & { kind: "link" | "tree" };
const PAL = {
  dark: { primary: "#c6e68a", dim: "#5a5b61", text: "#f1f1ee", bg: "#0c0d10", link: "rgba(198,230,138,.55)", tree: "rgba(255,255,255,.1)" },
  light: { primary: "#4f7a12", dim: "#a3a597", text: "#1a1d12", bg: "#e8e6de", link: "rgba(79,122,18,.6)", tree: "rgba(26,29,18,.14)" },
};
const rad = (n: GN) => (n.folder ? 6 : 5) + Math.min(n.deg, 8) * 1.2;

export function GraphView() {
  const ws = useWs();
  const router = useRouter();
  const { resolvedTheme } = useTheme();
  const pal = PAL[resolvedTheme === "light" ? "light" : "dark"];
  const palRef = useRef(pal);
  const [tree, setTree] = useState(true);
  const [hover, setHover] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const st = useRef({ x: 0, y: 0, k: 1, hover: null as string | null, nodes: [] as GN[], links: [] as GL[], sim: null as Simulation<GN, GL> | null, size: [800, 600] });
  const prev = useRef(new Map<string, [number, number]>());

  const data = useMemo(() => {
    const ids = new Set(ws.nodes.map((n) => n.id));
    const edges: [string, string, "link" | "tree"][] = ws.links.filter(([a, b]) => ids.has(a) && ids.has(b)).map(([a, b]) => [a, b, "link"]);
    if (tree) ws.nodes.forEach((n) => n.parentId && ids.has(n.parentId) && edges.push([n.parentId, n.id, "tree"]));
    const linked = new Set(ws.links.flat());
    return { nodes: ws.nodes.filter((n) => tree || linked.has(n.id)), edges };
  }, [ws.nodes, ws.links, tree]);
  const key = data.nodes.map((n) => n.id + n.name).join() + "|" + data.edges.map((e) => e.join()).join();

  const draw = () => {
    const c = cv.current, s = st.current;
    if (!c) return;
    const { primary: PRIMARY, dim: DIM, text: TEXT, bg: BG, link, tree: treeC } = palRef.current;
    const ctx = c.getContext("2d")!, dpr = devicePixelRatio || 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, s.size[0], s.size[1]);
    ctx.translate(s.x + s.size[0] / 2, s.y + s.size[1] / 2); ctx.scale(s.k, s.k);
    const near = new Set<string>();
    if (s.hover) s.links.forEach((l) => { const a = (l.source as GN).id, b = (l.target as GN).id; if (a === s.hover) near.add(b); if (b === s.hover) near.add(a); });
    for (const l of s.links) {
      const a = l.source as GN, b = l.target as GN, hot = s.hover && (a.id === s.hover || b.id === s.hover);
      ctx.beginPath(); ctx.moveTo(a.x!, a.y!); ctx.lineTo(b.x!, b.y!);
      ctx.strokeStyle = hot ? PRIMARY : l.kind === "link" ? link : treeC;
      ctx.globalAlpha = s.hover && !hot ? 0.25 : 1; ctx.lineWidth = (l.kind === "link" ? 1.4 : 1) / s.k; ctx.stroke();
    }
    for (const n of s.nodes) {
      const r = rad(n), dim = s.hover && n.id !== s.hover && !near.has(n.id);
      ctx.globalAlpha = dim ? 0.3 : 1;
      ctx.beginPath(); ctx.arc(n.x!, n.y!, r, 0, 7);
      ctx.fillStyle = n.color; ctx.fill();
      ctx.lineWidth = 1.5 / s.k; ctx.strokeStyle = n.id === s.hover ? TEXT : n.folder ? DIM : BG; ctx.stroke();
      if (s.k > 0.6 || n.id === s.hover || near.has(n.id)) {
        const f = 12 / Math.max(s.k, 0.8);
        ctx.fillStyle = TEXT; ctx.font = `${f}px system-ui, sans-serif`; ctx.textAlign = "center";
        ctx.fillText(n.name.length > 24 ? n.name.slice(0, 23) + "…" : n.name, n.x!, n.y! + r + f + 2);
      }
    }
    ctx.globalAlpha = 1;
  };

  // (re)build the simulation when the node/edge set changes, keeping existing positions
  useEffect(() => {
    const s = st.current;
    const deg = new Map<string, number>();
    data.edges.forEach(([a, b, k]) => { if (k === "link") { deg.set(a, (deg.get(a) ?? 0) + 1); deg.set(b, (deg.get(b) ?? 0) + 1); } });
    s.nodes.forEach((n) => prev.current.set(n.id, [n.x!, n.y!]));
    s.nodes = data.nodes.map((n) => { const p = prev.current.get(n.id); return { id: n.id, name: n.name, folder: n.type === "folder", deg: deg.get(n.id) ?? 0, color: n.type === "folder" ? "#8a8c80" : colorOf(n.parentId ?? n.id), x: p?.[0], y: p?.[1] }; });
    s.links = data.edges.map(([source, target, kind]) => ({ source, target, kind }));
    s.sim?.stop();
    s.sim = forceSimulation(s.nodes)
      .force("link", forceLink<GN, GL>(s.links).id((d) => d.id).distance((l) => (l.kind === "tree" ? 60 : 120)).strength((l) => (l.kind === "tree" ? 0.5 : 0.25)))
      .force("charge", forceManyBody().strength(-320))
      .force("center", forceCenter(0, 0))
      .force("collide", forceCollide<GN>().radius((d) => rad(d) + 6))
      .on("tick", draw);
    return () => { s.sim?.stop(); };
  }, [key]); // eslint-disable-line

  useEffect(() => {
    const el = box.current!, c = cv.current!;
    const fit = () => { const { width, height } = el.getBoundingClientRect(), d = devicePixelRatio || 1; c.width = width * d; c.height = height * d; st.current.size = [width, height]; draw(); };
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect();
  }, []); // eslint-disable-line

  // pointer: drag node / pan / wheel + pinch zoom / tap to open
  useEffect(() => {
    const c = cv.current!, s = st.current;
    const world = (e: PointerEvent) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left - s.size[0] / 2 - s.x) / s.k, (e.clientY - r.top - s.size[1] / 2 - s.y) / s.k]; };
    const pick = (e: PointerEvent) => { const [wx, wy] = world(e); return [...s.nodes].reverse().find((n) => Math.hypot(n.x! - wx, n.y! - wy) <= rad(n) + 4); };
    const pts = new Map<number, [number, number]>();
    let drag: GN | undefined, pan = false, moved = 0, pinch = 0;
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0;
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); drag = undefined; pan = false; return; }
      drag = pick(e); pan = !drag;
      if (drag) { drag.fx = drag.x; drag.fy = drag.y; s.sim?.alphaTarget(0.3).restart(); }
    };
    const move = (e: PointerEvent) => {
      const last = pts.get(e.pointerId);
      if (last) pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); s.k = Math.min(4, Math.max(0.2, s.k * (d / pinch))); pinch = d; draw(); return; }
      if (last) moved += Math.abs(e.clientX - last[0]) + Math.abs(e.clientY - last[1]);
      if (drag) { const [wx, wy] = world(e); drag.fx = wx; drag.fy = wy; }
      else if (pan && last) { s.x += e.clientX - last[0]; s.y += e.clientY - last[1]; draw(); }
      else { const h = pick(e)?.id ?? null; if (h !== s.hover) { s.hover = h; setHover(h); if (h) setSel(h); c.style.cursor = h ? "pointer" : "grab"; draw(); } }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (drag) { if (moved < 5) router.push(`/app/${drag.id}`); drag.fx = drag.fy = null; s.sim?.alphaTarget(0); }
      drag = undefined; pan = false;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); s.k = Math.min(4, Math.max(0.2, s.k * Math.exp(-e.deltaY * 0.0015))); draw(); };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move); c.addEventListener("pointerup", up); c.addEventListener("pointercancel", up); c.addEventListener("wheel", wheel, { passive: false });
    return () => { c.removeEventListener("pointerdown", down); c.removeEventListener("pointermove", move); c.removeEventListener("pointerup", up); c.removeEventListener("pointercancel", up); c.removeEventListener("wheel", wheel); };
  }, [router]); // eslint-disable-line

  useEffect(() => { palRef.current = pal; draw(); }, [pal]); // eslint-disable-line
  const zoom = (f: number) => { st.current.k = Math.min(4, Math.max(0.2, st.current.k * f)); draw(); };
  const sn = ws.byId(sel ?? "");
  const rel = sn ? [...new Set(ws.links.filter(([a, b]) => a === sn.id || b === sn.id).map(([a, b]) => (a === sn.id ? b : a)))].map((i) => ws.byId(i)).filter(Boolean) as typeof ws.nodes : [];

  return (
    <div className="flex h-full min-h-[420px]">
      <div className="relative min-w-0 flex-1 overflow-hidden" ref={box}>
        <canvas ref={cv} className="absolute inset-0 size-full cursor-grab touch-none" />
        <div className="pointer-events-none absolute inset-x-4 top-3 flex flex-wrap items-start justify-between gap-2 sm:inset-x-6 sm:top-4">
          <div className="pointer-events-auto flex items-center gap-1"><SidebarTrigger className="-ml-1 size-8 text-muted-foreground md:hidden" /><h1 className="text-[32px] leading-10">How your notes connect</h1></div>
          <Toggle size="sm" variant="outline" className="pointer-events-auto rounded-full data-[state=on]:border-brand/60 data-[state=on]:bg-transparent data-[state=on]:text-brand" pressed={tree} onPressedChange={setTree}>Show folders</Toggle>
        </div>
        <div className="absolute bottom-4 right-4 flex flex-col gap-1.5">
          <Button size="icon" variant="outline" className="size-9 bg-card/90" aria-label="Zoom in" onClick={() => zoom(1.3)}><Plus size={16} /></Button>
          <Button size="icon" variant="outline" className="size-9 bg-card/90" aria-label="Zoom out" onClick={() => zoom(1 / 1.3)}><Minus size={16} /></Button>
          <Button size="icon" variant="outline" className="size-9 bg-card/90" aria-label="Reset view" onClick={() => { Object.assign(st.current, { x: 0, y: 0, k: 1 }); draw(); }}><Scan size={16} /></Button>
        </div>
        {ws.ready && !data.nodes.length && <div className="absolute inset-0 grid place-items-center px-6 text-center text-muted-foreground">Nothing to show yet. Link notes by typing [[ in the editor.</div>}
      </div>
      <aside className="hidden w-[280px] shrink-0 flex-col gap-3 border-l p-4 lg:flex">
        {sn ? <>
          <div><p className="text-xs text-muted-foreground">Selected note</p><h2 className="mt-1 text-2xl leading-8">{sn.name}</h2><p className="mt-1 text-sm text-muted-foreground">{rel.length} link{rel.length === 1 ? "" : "s"}</p></div>
          <ul className="min-h-0 space-y-2 overflow-y-auto">{rel.map((r) => <li key={r.id}><button onClick={() => setSel(r.id)} className="w-full truncate rounded-lg border px-3 py-2 text-left text-sm hover:border-brand/40">{r.name}</button></li>)}</ul>
          <Button onClick={() => router.push(`/app/${sn.id}`)}>Open {sn.type === "folder" ? "folder" : "note"}</Button>
        </> : <p className="text-sm text-muted-foreground">Hover a note to see what it links to.</p>}
      </aside>
    </div>
  );
}
