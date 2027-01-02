"use client";
/** Custom BlockNote block: a task with a checkbox and a day. */
import { createExtension } from "@blocknote/core";
import { createReactBlockSpec } from "@blocknote/react";
import { CalendarDays, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Today in the user's own calendar (not UTC), plus `by` days. */
export const day = (by = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + by);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const label = (v: string) => v === day() ? "Today" : v === day(1) ? "Tomorrow" : v === day(-1) ? "Yesterday"
  : v ? new Date(`${v}T00:00`).toLocaleDateString("en", { weekday: "short", day: "numeric", month: "short" }) : "Set date";

/** Enter at the end of a task starts the next one on the same day; Enter on an empty task leaves the list. */
const enter = createExtension({
  key: "task-enter",
  keyboardShortcuts: {
    Enter: ({ editor }) => {
      const block = editor.getTextCursorPosition().block as unknown as { id: string; type: string; props: { day: string }; content: unknown[] };
      if (block.type !== "task") return false;
      if (!block.content.length) { editor.updateBlock(block.id, { type: "paragraph" }); return true; }
      const { $from, empty } = editor.prosemirrorState.selection;
      if (!empty || $from.parentOffset !== $from.parent.content.size) return false; // mid-text: normal split
      const [next] = editor.insertBlocks([{ type: "task", props: { day: block.props.day } } as never], block.id, "after");
      editor.setTextCursorPosition(next, "start");
      return true;
    },
  },
});

export const Task = createReactBlockSpec(
  { type: "task", propSchema: { done: { default: false }, day: { default: "" } }, content: "inline" },
  {
    render: ({ block, editor, contentRef }) => {
      const { done, day: on } = block.props;
      const late = !done && !!on && on < day();
      const set = (props: { done?: boolean; day?: string }) => editor.updateBlock(block, { props });
      const chip = cn("flex shrink-0 select-none items-center gap-1.5 rounded-full bg-muted px-3 text-xs font-medium leading-7 text-muted-foreground", !done && on === day() && "bg-brand/15 text-brand", late && "bg-destructive/15 text-destructive");
      const face = <><CalendarDays size={13} />{late ? `Overdue · ${label(on)}` : label(on)}</>;
      return (
        <div className={cn("group my-0.5 flex w-full items-start gap-3 rounded-2xl border border-l-4 bg-card px-3 py-2 transition-all duration-200 hover:-translate-y-px hover:shadow-md",
          !done && on === day() && "border-l-brand!", late && "border-l-destructive!", done && "border-l-brand/40! bg-brand/5")}>
          <button type="button" contentEditable={false} role="checkbox" aria-checked={done} aria-label="Task done" disabled={!editor.isEditable} onClick={() => set({ done: !done })}
            className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-2 border-muted-foreground/60 transition-all duration-200 enabled:hover:scale-110 enabled:hover:border-brand enabled:active:scale-90", done && "border-primary bg-primary text-primary-foreground")}>
            <Check size={14} strokeWidth={3} className={cn("transition-all duration-300", done ? "rotate-0 scale-100" : "-rotate-45 scale-0")} />
          </button>
          <div className="relative min-w-0 flex-1 self-center">
            <div ref={contentRef} className={cn("transition-colors", done && "text-muted-foreground line-through decoration-brand/60")} />
            {/* our own placeholder: BlockNote's lands after the whole block, beside the date (hidden in globals.css) */}
            {!block.content.length && editor.isEditable && <span contentEditable={false} className="pointer-events-none absolute inset-0 select-none truncate text-muted-foreground/60">What needs to be done?</span>}
          </div>
          <div contentEditable={false} className="shrink-0">
            {!editor.isEditable ? <span className={chip}>{face}</span> : (
              <Popover>
                <PopoverTrigger asChild><button type="button" aria-label="Task date" className={cn(chip, "transition-transform hover:scale-105")}>{face}</button></PopoverTrigger>
                <PopoverContent align="end" className="w-52 space-y-1 rounded-2xl p-2">
                  {([["Today", 0], ["Tomorrow", 1], ["Next week", 7]] as const).map(([name, by]) => <Button key={name} variant={on === day(by) ? "default" : "ghost"} size="sm" className="w-full justify-start rounded-xl" onClick={() => set({ day: day(by) })}>{name}</Button>)}
                  <Input type="date" aria-label="Pick a date" value={on} onChange={(e) => e.target.value && set({ day: e.target.value })} className="rounded-xl" />
                </PopoverContent>
              </Popover>
            )}
          </div>
        </div>
      );
    },
  },
  [enter],
);
