"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Layers, ListChecks, Loader2, MessageSquareText, PenLine, Sparkles, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CARD_TYPES, type CardType, type Graded, type Question } from "@/lib/study/types";
import { cn } from "@/lib/utils";
import { call, toast } from "../ui";
import { QuestionCard } from "./question";

const kinds: Record<CardType, [string, string, typeof ListChecks]> = {
  mcq: ["Multiple choice", "Pick the right one", ListChecks],
  short: ["Short answer", "Write a line or two", PenLine],
  flashcard: ["Flashcards", "Flip and check yourself", Layers],
  explain: ["Explain it", "In your own words", MessageSquareText],
};

/** Asks what kind of practice you want, then runs it. Each type keeps its last set until you generate again. */
export function Practice({ id }: { id: string }) {
  const [type, setType] = useState<CardType>("mcq");
  const [count, setCount] = useState(5);
  const [questions, setQuestions] = useState<Question[] | null>(null);
  const [busy, setBusy] = useState(false);
  const url = `/api/nodes/${id}/study/practice`;
  useEffect(() => {
    call<Question[]>(url).then((saved) => { setQuestions(saved); if (saved.length) setType(saved[saved.length - 1].type); })
      .catch((e) => { toast.error(e.message); setQuestions([]); });
  }, [url]);
  if (!questions) return <div className="space-y-3"><Skeleton className="h-44 rounded-2xl" /><Skeleton className="h-11 rounded-full" /></div>;

  const shown = questions.filter((q) => q.type === type);
  const done = shown.filter((q) => q.result).length;
  const right = shown.filter((q) => q.result?.correct).length;
  const finished = shown.length > 0 && done === shown.length;
  const answered = (qid: string, result: Graded) => setQuestions((all) => all && all.map((q) => (q.id === qid ? { ...q, result } : q)));

  const start = async () => {
    setBusy(true);
    try {
      const made = await call<Question[]>(url, "POST", { type, count });
      setQuestions((all) => [...(all ?? []).filter((q) => q.type !== type), ...made]);
    }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 p-0.5 md:grid md:h-full md:grid-cols-[17rem_minmax(0,1fr)] md:gap-6 md:space-y-0">
      <div className="space-y-3 md:min-h-0 md:overflow-y-auto md:p-0.5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Practice type</legend>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-1">{CARD_TYPES.map((t) => {
          const [label, hint, Icon] = kinds[t];
          return (
            <Button key={t} variant="outline" aria-pressed={t === type} onClick={() => setType(t)} className={cn("h-auto justify-start gap-3 whitespace-normal rounded-xl border-border bg-card p-2 text-left hover:border-brand/50 hover:bg-brand/5 hover:text-foreground", t === type && "border-brand/60 bg-brand/10 hover:border-brand/60 hover:bg-brand/10")}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors", t === type ? "bg-brand/15 text-brand" : "bg-muted text-muted-foreground")}><Icon className="!size-5" /></span>
              <span className="min-w-0">
                <span className="block text-sm font-medium leading-5">{label}</span>
                <span className="block text-xs font-normal leading-4 text-muted-foreground">{hint}</span>
              </span>
            </Button>
          );
        })}</div>
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <span id="study-count" className="text-sm font-medium">Questions</span>
        <div role="group" aria-labelledby="study-count" className="flex gap-1 rounded-full bg-muted p-1">{[3, 5, 10].map((n) => <Button key={n} size="sm" variant="ghost" aria-pressed={n === count} onClick={() => setCount(n)} className={cn("h-8 w-11 rounded-full hover:bg-foreground/10", n === count ? "bg-foreground/10 text-foreground" : "text-muted-foreground")}>{n}</Button>)}</div>
      </div>
      <Button size="lg" variant={shown.length && !finished ? "outline" : "default"} className="w-full rounded-full" disabled={busy} onClick={start}>{busy ? <><Loader2 className="animate-spin" />Writing questions…</> : <><Sparkles />{shown.length ? "Generate again" : "Start"}</>}</Button>
      </div>

      <div className="space-y-4 md:min-h-0 md:overflow-y-auto md:pr-2">
      {!shown.length && <div className="grid min-h-48 place-items-center rounded-2xl border border-dashed p-6 text-center md:h-full">
        <div>
          {busy ? <Loader2 className="mx-auto size-8 animate-spin text-brand" /> : <Sparkles className="mx-auto size-8 text-brand" />}
          <p className="mt-3 font-display text-lg">{busy ? "Writing questions…" : "Your questions appear here"}</p>
          <p className="mt-1 text-sm text-muted-foreground">Pick a type and how many, then press Start.</p>
        </div>
      </div>}

      {shown.length > 0 && <div className="sticky top-0 z-10 space-y-1.5 bg-background pb-2" role="status">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">{done} of {shown.length} answered</span>
          <span className="font-medium text-brand">{right} correct</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted"><motion.div className="h-full rounded-full bg-primary" initial={false} animate={{ width: `${(done / shown.length) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} /></div>
      </div>}

      {/* other types are hidden, not removed, so their answers survive switching */}
      {questions.map((q) => <div key={q.id} hidden={q.type !== type}><QuestionCard id={id} q={q} n={questions.filter((x) => x.type === q.type).indexOf(q) + 1} onResult={(r) => answered(q.id, r)} /></div>)}

      {finished && <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 16 }} className="rounded-2xl border border-brand/40 bg-brand/10 p-5 text-center">
        <Trophy className="mx-auto size-9 text-brand" />
        <p className="mt-2 font-display text-2xl">{right} / {shown.length}</p>
        <p className="text-sm text-muted-foreground">{right === shown.length ? "All correct. Brilliant!" : right * 2 >= shown.length ? "Nice work. The missed ones will come back." : "Keep going. The missed ones will come back."}</p>
      </motion.div>}
      </div>
    </div>
  );
}
