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

const rise = (i: number) => ({ initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: i * 0.06 } });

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
  const label = busy ? <><Loader2 className="animate-spin" />Summarizing…</> : sheet ? <><RefreshCw />Generate again</> : <><Sparkles />Summarize this page</>;

  const dueNow = (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 text-sm font-medium"><Clock size={16} />Due now ({data.due.length})</h3>
      {data.due.length ? data.due.map((q, i) => <QuestionCard key={q.id} id={id} q={q} n={i + 1} />)
        : <p className="flex items-center gap-2 rounded-xl bg-muted px-3 py-3 text-sm text-muted-foreground"><CheckCircle2 size={16} className="shrink-0 text-brand" />Nothing due. Questions you miss come back after 1, 3 and 7 days.</p>}
    </section>
  );

  return (
    <div className="space-y-5 p-0.5">
      {data.due.length > 0 && dueNow}

      {!sheet && <div className="rounded-2xl border border-dashed border-brand/50 px-6 py-10 text-center">
        <BookOpenText className="mx-auto size-10 text-brand" />
        <p className="mt-3 font-display text-xl">The short version of this page</p>
        <p className="mt-1 text-sm text-muted-foreground">Complete, organised notes to revise from. Long pages can take a few minutes.</p>
        <Button size="lg" className="mt-5 rounded-full" disabled={busy} onClick={build}>{label}</Button>
      </div>}

      {sheet && <>
        {data.stale && <p className="rounded-xl bg-muted px-3 py-2 text-sm">The page changed since this summary was made. Generate again to update it.</p>}
        <motion.section {...rise(0)}><Markdown>{sheet.notes}</Markdown></motion.section>
      </>}

      {data.due.length === 0 && dueNow}

      {sheet && <Button variant="outline" className="w-full rounded-full" disabled={busy} onClick={build}>{label}</Button>}
    </div>
  );
}
