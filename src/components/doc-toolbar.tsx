"use client";
import { useEffect, useReducer, useState } from "react";
import { CommentsExtension } from "@blocknote/core/comments";
import { AlignCenter, AlignLeft, AlignRight, Bold, CheckSquare, Download, Highlighter, Italic, Link2, List, ListOrdered, MessageSquarePlus, Minus, Plus, Redo2, Strikethrough, Underline, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { IconBtn } from "./ui";
import type { Handle } from "./editor";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Ed = Handle["editor"] & Record<string, any>;

const SIZES = [["0.75em", "0.75x"], ["1em", "1x"], ["1.25em", "1.25x"], ["1.5em", "1.5x"], ["2em", "2x"], ["2.5em", "2.5x"], ["3em", "3x"], ["4em", "4x"]];
// BlockNote's color names -> swatch (dark theme values)
const COLORS: [string, string][] = [["default", "var(--foreground)"], ["gray", "#9b9a97"], ["brown", "#a27763"], ["red", "#e5605a"], ["orange", "#e8913a"], ["yellow", "#e0b84a"], ["green", "#c6e68a"], ["blue", "#5b9bd5"], ["purple", "#b8a4f5"], ["pink", "#e07bb0"]];
const BLOCKS: [string, string, any?][] = [["paragraph", "Normal text"], ["heading:1", "Heading 1"], ["heading:2", "Heading 2"], ["heading:3", "Heading 3"], ["bulletListItem", "Bulleted list"], ["numberedListItem", "Numbered list"], ["checkListItem", "Checklist"], ["quote", "Quote"], ["codeBlock", "Code"]];

// marker-pen colors (the CSS for [data-hl] lives in globals.css)
export const HIGHLIGHTS: [string, string][] = [["yellow", "#fde047"], ["green", "#86efac"], ["blue", "#7dd3fc"], ["pink", "#f9a8d4"], ["orange", "#fdba74"], ["purple", "#c4b5fd"]];

function Swatches({ kind, ed, active }: { kind: "textColor" | "backgroundColor"; ed: Ed; active?: string }) {
  return (
    <div className="grid grid-cols-5 gap-1.5">
      {COLORS.map(([name, hex]) => (
        <button key={name} type="button" aria-label={name} title={name} onMouseDown={(e) => e.preventDefault()} onClick={() => ed.addStyles({ [kind]: name })}
          className={cn("size-6 rounded-md border transition-transform hover:scale-110", active === name && "ring-2 ring-ring")}
          style={kind === "textColor" ? { color: hex, background: "var(--card)" } : { background: name === "default" ? "transparent" : hex + "55" }}>
          {kind === "textColor" ? <span className="text-xs font-medium">A</span> : name === "default" ? <span className="text-xs text-muted-foreground">∅</span> : null}
        </button>
      ))}
    </div>
  );
}

export function DocToolbar({ editor, editable, onExport }: { editor: Handle["editor"]; editable: boolean; onExport: (k: "pdf" | "md") => void }) {
  const ed = editor as Ed;
  const [, bump] = useReducer((x: number) => x + 1, 0);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const a = ed.onSelectionChange(bump), b = ed.onChange(bump);
    return () => { a?.(); b?.(); };
  }, [ed]);

  const styles = ed.getActiveStyles?.() ?? {};
  const blocks: any[] = ed.getSelection()?.blocks ?? [ed.getTextCursorPosition().block];
  const first = blocks[0];
  const blockKey = first ? (first.type === "heading" ? `heading:${first.props.level}` : first.type) : "paragraph";
  const size = styles.fontSize ?? "1em";
  const setBlock = (key: string) => {
    const [type, level] = key.split(":");
    blocks.forEach((b) => ed.updateBlock(b, { type, props: level ? { level: +level } : {} }));
    ed.focus();
  };
  const align = (textAlignment: string) => { blocks.forEach((b) => "textAlignment" in b.props && ed.updateBlock(b, { props: { textAlignment } })); ed.focus(); };
  const step = (d: number) => { const i = SIZES.findIndex(([v]) => v === size); const n = SIZES[Math.min(SIZES.length - 1, Math.max(0, (i < 0 ? 1 : i) + d))][0]; n === "1em" ? ed.removeStyles({ fontSize: size }) : ed.addStyles({ fontSize: n }); };
  const setSize = (v: string) => { v === "1em" ? styles.fontSize && ed.removeStyles({ fontSize: styles.fontSize }) : ed.addStyles({ fontSize: v }); ed.focus(); };
  const tog = (k: "bold" | "italic" | "underline" | "strike") => { ed.toggleStyles({ [k]: true }); ed.focus(); };
  const keep = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() }; // keep the text selection when clicking tools
  const T = (k: "bold" | "italic" | "underline" | "strike", label: string, children: React.ReactNode) => (
    <IconBtn key={k} label={label} {...keep} onClick={() => tog(k)} className={cn(styles[k] && "bg-accent text-foreground")}>{children}</IconBtn>
  );
  const L = (type: string, label: string, children: React.ReactNode) => (
    <IconBtn key={type} label={label} {...keep} onClick={() => setBlock(blockKey === type ? "paragraph" : type)} className={cn(blockKey === type && "bg-accent text-foreground")}>{children}</IconBtn>
  );
  const A = (v: string, label: string, children: React.ReactNode) => (
    <IconBtn key={v} label={label} {...keep} onClick={() => align(v)} className={cn((first?.props?.textAlignment ?? "left") === v && "bg-accent text-foreground")}>{children}</IconBtn>
  );

  return (
    <div className="sticky top-12 z-10 border-b bg-background/90 backdrop-blur">
      <div className="flex h-11 items-center gap-0.5 overflow-x-auto px-3 md:px-4 [scrollbar-width:none] [&_button]:shrink-0 pointer-coarse:[&_button]:min-w-9">
        {editable && <>
          <IconBtn label="Undo" {...keep} onClick={() => ed.undo()}><Undo2 size={16} /></IconBtn>
          <IconBtn label="Redo" {...keep} onClick={() => ed.redo()}><Redo2 size={16} /></IconBtn>
          <Separator orientation="vertical" className="mx-1.5 h-5" />
          <Select value={blockKey} onValueChange={setBlock}>
            <SelectTrigger className="h-8 w-[136px] border-0 bg-transparent px-2 text-sm shadow-none hover:bg-accent"><SelectValue /></SelectTrigger>
            <SelectContent onCloseAutoFocus={(e) => e.preventDefault()}>{BLOCKS.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          <Separator orientation="vertical" className="mx-1.5 h-5" />
          <IconBtn label="Smaller text" {...keep} onClick={() => step(-1)}><Minus size={16} /></IconBtn>
          <Select value={size} onValueChange={setSize}>
            <SelectTrigger className="h-8 w-[76px] border-0 bg-transparent px-2 text-sm tabular-nums shadow-none hover:bg-accent"><SelectValue>{SIZES.find(([v]) => v === size)?.[1] ?? size}</SelectValue></SelectTrigger>
            <SelectContent onCloseAutoFocus={(e) => e.preventDefault()}>{SIZES.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent>
          </Select>
          <IconBtn label="Bigger text" {...keep} onClick={() => step(1)}><Plus size={16} /></IconBtn>
          <Separator orientation="vertical" className="mx-1.5 h-5" />
          {T("bold", "Bold", <Bold size={16} />)}
          {T("italic", "Italic", <Italic size={16} />)}
          {T("underline", "Underline", <Underline size={16} />)}
          {T("strike", "Strikethrough", <Strikethrough size={16} />)}
          <Popover>
            <PopoverTrigger asChild><IconBtn label="Text color" {...keep}><span className="text-sm font-medium leading-none" style={{ color: COLORS.find(([n]) => n === styles.textColor)?.[1], borderBottom: "2px solid currentColor" }}>A</span></IconBtn></PopoverTrigger>
            <PopoverContent className="w-auto p-2" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}><Swatches kind="textColor" ed={ed} active={styles.textColor} /></PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger asChild><IconBtn label="Highlight" {...keep}><Highlighter size={16} style={{ color: HIGHLIGHTS.find(([n]) => n === styles.highlight)?.[1] }} /></IconBtn></PopoverTrigger>
            <PopoverContent className="flex w-auto items-center gap-1.5 p-2" onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}>
              {HIGHLIGHTS.map(([name, hex]) => (
                <button key={name} type="button" aria-label={`${name} highlight`} title={name} onMouseDown={(e) => e.preventDefault()} onClick={() => ed.addStyles({ highlight: name })}
                  className={cn("size-6 rounded-md border transition-transform hover:scale-110", styles.highlight === name && "ring-2 ring-ring")} style={{ background: hex }} />
              ))}
              <button type="button" aria-label="No highlight" title="Remove highlight" onMouseDown={(e) => e.preventDefault()} onClick={() => styles.highlight && ed.removeStyles({ highlight: styles.highlight })} className="grid size-6 place-items-center rounded-md border text-xs text-muted-foreground transition-transform hover:scale-110">∅</button>
            </PopoverContent>
          </Popover>
          <Popover onOpenChange={(o) => o && setUrl(ed.getSelectedLinkUrl?.() ?? "")}>
            <PopoverTrigger asChild><IconBtn label="Link" {...keep}><Link2 size={16} /></IconBtn></PopoverTrigger>
            <PopoverContent className="flex w-72 gap-2 p-2" align="start">
              <Input autoFocus value={url} placeholder="Paste a link" onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && url.trim()) { ed.createLink(/^https?:|^mailto:/.test(url) ? url : `https://${url}`); ed.focus(); } }} />
              <Button size="sm" onClick={() => { if (url.trim()) { ed.createLink(/^https?:|^mailto:/.test(url) ? url : `https://${url}`); ed.focus(); } }}>Apply</Button>
            </PopoverContent>
          </Popover>
          <IconBtn label="Comment on selection" {...keep} onClick={() => ed.getExtension(CommentsExtension)?.startPendingComment()}><MessageSquarePlus size={16} /></IconBtn>
          <Separator orientation="vertical" className="mx-1.5 h-5" />
          {A("left", "Align left", <AlignLeft size={16} />)}
          {A("center", "Align center", <AlignCenter size={16} />)}
          {A("right", "Align right", <AlignRight size={16} />)}
          <Separator orientation="vertical" className="mx-1.5 h-5" />
          {L("bulletListItem", "Bulleted list", <List size={16} />)}
          {L("numberedListItem", "Numbered list", <ListOrdered size={16} />)}
          {L("checkListItem", "Checklist", <CheckSquare size={16} />)}
        </>}
        <div className="ml-auto hidden pl-2 sm:block">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="sm"><Download size={16} /><span className="hidden xl:inline">Download</span></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => onExport("pdf")}>PDF document</DropdownMenuItem>
              <DropdownMenuItem onClick={() => onExport("md")}>Markdown</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </div>
  );
}
