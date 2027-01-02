"use client";
import type { ReactNode } from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";

/** One top bar for every page: sidebar toggle + context on the left, optional centered title, actions on the right. */
export function TopBar({ children, center, right, loading }: { children?: ReactNode; center?: ReactNode; right?: ReactNode; loading?: boolean }) {
  return (
    <header className="sticky top-0 z-10 grid h-12 shrink-0 grid-cols-[auto_1fr_auto] items-center gap-2 bg-background/85 px-3 backdrop-blur md:grid-cols-[1fr_minmax(0,auto)_1fr] md:px-4">
      <div className="flex min-w-0 items-center gap-2">
        <SidebarTrigger className="-ml-1 size-8 shrink-0 text-muted-foreground" />
        <div className={center ? "hidden min-w-0 md:block" : "min-w-0 flex-1"}>{children}</div>
      </div>
      {center ? <div className="flex min-w-0 items-center justify-center">{center}</div> : <div />}
      <div className="flex shrink-0 items-center justify-end gap-1">{right}</div>
      {!loading && <div aria-hidden className="scroll-progress absolute inset-x-0 bottom-0 h-0.5 bg-brand" />}
      {loading && <div role="progressbar" aria-label="Loading" className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden bg-brand/20"><div className="h-full w-1/3 animate-[load_1.1s_ease-in-out_infinite] rounded-full bg-brand" /></div>}
    </header>
  );
}
