"use client";
import { BlockNoteEditor } from "@blocknote/core";
import { blocksToYXmlFragment } from "@blocknote/core/yjs";
import { unzipSync } from "fflate";
import * as Y from "yjs";
import { schema } from "@/components/editor";

/** Importers run in the browser: files are parsed to BlockNote blocks, turned into a Yjs update and sent to /api/nodes/:id/import. */
type Doc = { dir: string[]; name: string; md?: string; html?: string; tags: string[]; from: string };
export type Result = { folders: number; docs: number; images: number; skipped: string[]; failed: string[]; firstId?: string };

const MAX_DOCS = 500, MAX_BYTES = 150 * 1024 * 1024, MAX_ENTRY = 50 * 1024 * 1024;
const IMG = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;
const TEXT = /\.(md|markdown|txt|html?)$/i;
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", bmp: "image/bmp" };

async function post<T>(url: string, body: unknown): Promise<T> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.text()) || r.statusText);
  return r.json();
}
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
/* eslint-disable @typescript-eslint/no-explicit-any */
const plain = (bs: any[]): string => bs.map((b) => (Array.isArray(b.content) ? b.content.map((c: any) => c.text ?? c.props?.title ?? "").join("") : "") + " " + plain(b.children ?? [])).join(" ").replace(/\s+/g, " ").trim();
/** "Page Name 0123456789abcdef0123456789abcdef" (Notion) → "Page Name"; extension dropped. */
const clean = (s: string, ext = false) => (ext ? s.replace(/\.[^.]+$/, "") : s).replace(/\s+[0-9a-f]{32}$/i, "").trim();

type Files = Map<string, Uint8Array>;

function unzipInto(files: Files, data: Uint8Array, budget: { n: number }) {
  const out = unzipSync(data, { filter: (f) => !f.name.endsWith("/") && f.originalSize <= MAX_ENTRY && !/(^|\/)(__MACOSX|\.[^/]*)(\/|$)/.test(f.name) });
  for (const [path, bytes] of Object.entries(out)) {
    if ((budget.n += bytes.length) > MAX_BYTES) throw new Error("Too much data (150 MB max)");
    if (/\.zip$/i.test(path)) unzipInto(files, bytes, budget); // Notion nests zips ("Part-1.zip") inside the export
    else files.set(path, bytes);
  }
}

async function collect(list: File[]) {
  const files: Files = new Map(), budget = { n: 0 };
  for (const f of list) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if ((budget.n += bytes.length) > MAX_BYTES) throw new Error("Too much data (150 MB max)");
    if (/\.zip$/i.test(f.name)) unzipInto(files, bytes, budget);
    else files.set((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, bytes);
  }
  return files;
}

const norm = (p: string) => { const o: string[] = []; for (const s of p.split("/")) { if (s === "..") o.pop(); else if (s && s !== ".") o.push(s); } return o.join("/"); };

function fromFiles(files: Files): { docs: Doc[]; skipped: string[] } {
  const docs: Doc[] = [], skipped: string[] = [];
  for (const [path, bytes] of files) {
    if (!TEXT.test(path)) { if (!IMG.test(path)) skipped.push(path); continue; }
    const segs = path.split("/"), file = segs.pop()!, text = new TextDecoder().decode(bytes);
    const isHtml = /\.html?$/i.test(file);
    docs.push({ dir: segs.map((s) => clean(s)), name: clean(file, true) || "Untitled", tags: [], from: path, ...(isHtml ? { html: text } : { md: text }) });
  }
  return { docs, skipped };
}

/** Evernote .enex: one notebook folder per file, one note per <note>. Images/attachments aren't carried over (ENEX stores them keyed by MD5, which browsers can't compute). */
function fromEnex(files: Files): { docs: Doc[]; skipped: string[] } {
  const docs: Doc[] = [], skipped: string[] = [];
  for (const [path, bytes] of files) {
    if (!/\.enex$/i.test(path)) { skipped.push(path); continue; }
    const book = clean(path.split("/").pop()!, true) || "Evernote";
    const xml = new DOMParser().parseFromString(new TextDecoder().decode(bytes), "text/xml");
    xml.querySelectorAll("note").forEach((n) => {
      const enml = n.querySelector("content")?.textContent ?? "";
      const h = new DOMParser().parseFromString(enml.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>/gi, ""), "text/html");
      h.querySelectorAll("en-todo").forEach((t) => { const c = h.createElement("input"); c.type = "checkbox"; if (t.getAttribute("checked") === "true") c.setAttribute("checked", ""); t.replaceWith(c); });
      h.querySelectorAll("en-media,en-crypt,script,style").forEach((e) => e.remove());
      h.querySelectorAll("div").forEach((d) => { if (!d.querySelector("div,p,ul,ol,table,h1,h2,h3,h4,h5,h6,pre,blockquote")) { const p = h.createElement("p"); p.append(...d.childNodes); d.replaceWith(p); } });
      docs.push({ dir: [book], name: n.querySelector("title")?.textContent?.trim() || "Untitled", html: h.body.innerHTML, tags: [...n.querySelectorAll(":scope > tag")].map((t) => t.textContent ?? "").filter(Boolean), from: path });
    });
  }
  return { docs, skipped };
}

export async function importFiles(source: "notion" | "evernote" | "markdown", picked: File[], parentId: string | null, onProgress: (done: number, total: number, label: string) => void): Promise<Result> {
  const files = await collect(picked);
  const { docs, skipped } = source === "evernote" ? fromEnex(files) : fromFiles(files);
  if (!docs.length) throw new Error(source === "evernote" ? "No notes found. Export from Evernote as .enex." : "No Markdown or HTML files found.");
  if (docs.length > MAX_DOCS) throw new Error(`Too many notes (${docs.length}). Import ${MAX_DOCS} or fewer at a time.`);
  const res: Result = { folders: 0, docs: 0, images: 0, skipped, failed: [] };
  const editor = BlockNoteEditor.create({ schema });

  // A Notion page that also has sub-pages is a folder "X/" next to "X.md": keep the page inside its folder.
  const folderPaths = new Set<string>();
  docs.forEach((d) => d.dir.forEach((_, i) => folderPaths.add(d.dir.slice(0, i + 1).join("/"))));
  docs.forEach((d) => { if (folderPaths.has([...d.dir, d.name].join("/"))) d.dir = [...d.dir, d.name]; });

  const folderIds = new Map<string, string | null>([["", parentId]]);
  const ensure = async (dir: string[]): Promise<string | null> => {
    const key = dir.join("/");
    if (folderIds.has(key)) return folderIds.get(key)!;
    const up = await ensure(dir.slice(0, -1));
    const { id } = await post<{ id: string }>("/api/nodes", { type: "folder", name: dir[dir.length - 1] || "Imported", parentId: up });
    folderIds.set(key, id); res.folders++;
    return id;
  };

  const uploaded = new Map<string, string | null>();
  const upload = async (path: string): Promise<string | null> => {
    if (uploaded.has(path)) return uploaded.get(path)!;
    const bytes = files.get(path);
    let url: string | null = null;
    if (bytes && IMG.test(path) && bytes.length <= 15 * 1024 * 1024) {
      const ext = path.split(".").pop()!.toLowerCase();
      const fd = new FormData(); fd.append("file", new File([bytes as BlobPart], path.split("/").pop()!, { type: MIME[ext] ?? "image/png" }));
      const r = await fetch("/api/upload", { method: "POST", body: fd });
      if (r.ok) { url = (await r.json()).url; res.images++; }
    }
    uploaded.set(path, url);
    return url;
  };

  // markdown: local images → uploaded files; links to other exported pages → plain text; drop a leading "# Title" that repeats the name
  const prepare = async (d: Doc) => {
    let md = d.md!;
    const base = d.from.split("/").slice(0, -1).join("/");
    const imgs = [...md.matchAll(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)];
    for (const m of imgs) {
      if (/^(https?:|data:)/i.test(m[2])) continue;
      let p = m[2]; try { p = decodeURIComponent(p); } catch {}
      const url = await upload(norm(base ? `${base}/${p}` : p));
      md = md.replace(m[0], url ? `![${m[1]}](${url})` : m[1]);
    }
    md = md.replace(/(?<!!)\[([^\]]+)\]\((?!https?:|mailto:|#|\/api\/)[^)]*\)/g, "$1");
    const first = md.match(/^\s*#\s+(.+)\n/);
    if (first && first[1].trim() === d.name) md = md.slice(first[0].length);
    return md;
  };

  let done = 0;
  const one = async (d: Doc) => {
    try {
      onProgress(done, docs.length, d.name);
      const blocks = d.html !== undefined ? editor.tryParseHTMLToBlocks(d.html.includes("<body") ? new DOMParser().parseFromString(d.html, "text/html").body.innerHTML : d.html) : editor.tryParseMarkdownToBlocks(await prepare(d));
      const parent = await ensure(d.dir);
      const { id } = await post<{ id: string }>("/api/nodes", { type: "doc", name: d.name.slice(0, 200), parentId: parent, tags: d.tags });
      res.firstId ??= id;
      if (blocks.length) {
        const ydoc = new Y.Doc();
        blocksToYXmlFragment(editor, blocks as never, ydoc.getXmlFragment("document-store"));
        await post(`/api/nodes/${id}/import`, { state: b64(Y.encodeStateAsUpdate(ydoc)), text: plain(blocks as any[]) });
      }
      res.docs++;
    } catch (e) { res.failed.push(`${d.from}: ${(e as Error).message}`); }
    onProgress(++done, docs.length, d.name);
  };
  for (const d of docs) await ensure(d.dir); // folders first, in order, so ids are stable
  const queue = [...docs];
  await Promise.all(Array.from({ length: 3 }, async () => { for (let d = queue.shift(); d; d = queue.shift()) await one(d); }));
  return res;
}
