"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { BookOpenText, CheckCircle2, Clock, Loader2, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Revision as Data, Sheet } from "@/lib/study/types";
import { call, toast } from "../ui";
import { Markdown } from "./markdown";
import { QuestionCard } from "./question";

const rise = { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 } };

export function Revision({ id }: { id: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/nodes/${id}/study/revision`;
  useEffect(() => { call<Data>(url).then(setData).catch((e) => toast.error(e.message)); }, [url]);
  if (!data) return <div className="space-y-3"><Skeleton className="h-32 rounded-2xl" /><Skeleton className="h-20 rounded-2xl" /></div>;
  const { sheet } = data;

  const build = async () => {
    setBusy(true);
    try { const made = await call<Sheet>(url, "POST", { again: !!sheet }); setData({ ...data, sheet: made, stale: false }); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  const words = sheet?.notes.split(/\s+/).length ?? 0;

  const dueNow = (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-medium"><Clock size={16} className="text-brand" />Due now<span className="rounded-full bg-muted px-2 text-xs leading-5 tabular-nums">{data.due.length}</span></h3>
      {data.due.length ? data.due.map((q, i) => <QuestionCard key={q.id} id={id} q={q} n={i + 1} />)
        : <p className="flex items-center gap-3 rounded-2xl border bg-card p-3 text-sm text-muted-foreground"><CheckCircle2 size={20} className="shrink-0 text-brand" />Nothing due. Questions you miss come back after 1, 3 and 7 days.</p>}
    </section>
  );

  const writing = (
    <div role="status" className="space-y-3 rounded-2xl border bg-card p-5">
      <p className="flex items-center gap-2 text-sm font-medium"><Loader2 size={16} className="animate-spin text-brand" />Summarizing… long pages can take a few minutes.</p>
      {["w-2/5", "w-full", "w-11/12", "w-4/5", "w-full", "w-3/5"].map((w, i) => <Skeleton key={i} className={`h-3 ${w}`} />)}
    </div>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-0.5">
      {data.due.length > 0 && dueNow}

      {!sheet && (busy ? writing : <div className="rounded-2xl border bg-card px-6 py-9 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand/10 text-brand"><BookOpenText size={28} /></span>
        <p className="mt-4 font-display text-xl">The short version of this page</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">Complete, organised notes to revise from. Long pages can take a few minutes.</p>
        <Button size="lg" className="mt-5 rounded-full" onClick={build}><Sparkles />Summarize this page</Button>
      </div>)}

      {sheet && (busy ? writing : <>
        {data.stale && <div className="flex items-center justify-between gap-3 rounded-2xl border border-brand/40 bg-brand/10 py-2 pl-4 pr-2 text-sm">
          <span>The page changed since this summary was made.</span>
          <Button size="sm" className="shrink-0 rounded-full" onClick={build}><RefreshCw />Update</Button>
        </div>}
        <motion.section {...rise} className="overflow-hidden rounded-2xl border bg-card">
          <header className="flex items-center justify-between gap-3 border-b bg-muted/60 py-2 pl-4 pr-2">
            <div className="flex min-w-0 items-center gap-2">
              <BookOpenText size={16} className="shrink-0 text-brand" />
              <h3 className="text-sm font-medium">Summary</h3>
              <span className="truncate text-xs text-muted-foreground">{Math.max(1, Math.round(words / 200))} min read</span>
            </div>
            <Button size="sm" variant="ghost" className="shrink-0 rounded-full" onClick={build}><RefreshCw />Generate again</Button>
          </header>
          <div className="px-4 pb-4 pt-2 sm:px-6"><Markdown>{sheet.notes}</Markdown></div>
        </motion.section>
      </>)}

      {data.due.length === 0 && dueNow}
    </div>
  );
}
