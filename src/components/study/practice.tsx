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
    <div className="space-y-4 p-0.5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">What kind of practice do you need?</legend>
        <div className="grid grid-cols-4 gap-2">{CARD_TYPES.map((t) => {
          const [label, hint, Icon] = kinds[t];
          return (
            <Button key={t} variant="outline" aria-pressed={t === type} onClick={() => setType(t)} className={cn("h-auto flex-col items-center justify-start gap-1.5 whitespace-normal rounded-2xl px-1 py-3 text-center sm:px-2 transition-transform hover:-translate-y-0.5", t === type && "border-brand bg-brand/10 ring-1 ring-brand hover:bg-brand/15")}>
              <Icon className={cn("!size-5", t === type ? "text-brand" : "text-muted-foreground")} />
              <span className="text-xs font-medium leading-4 sm:text-sm">{label}</span>
              <span className="hidden text-xs font-normal text-muted-foreground sm:block">{hint}</span>
            </Button>
          );
        })}</div>
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <span id="study-count" className="text-sm font-medium">How many questions?</span>
        <div role="group" aria-labelledby="study-count" className="flex gap-1 rounded-full border bg-card p-1">{[3, 5, 10].map((n) => <Button key={n} size="sm" variant={n === count ? "default" : "ghost"} aria-pressed={n === count} onClick={() => setCount(n)} className="h-8 w-11 rounded-full">{n}</Button>)}</div>
      </div>
      <Button size="lg" className="w-full rounded-full" disabled={busy} onClick={start}>{busy ? <><Loader2 className="animate-spin" />Writing questions…</> : <><Sparkles />{shown.length ? "Generate again" : "Start"}</>}</Button>

      {shown.length > 0 && <div className="sticky top-0 z-10 space-y-1.5 bg-background py-2" role="status">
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
  );
}
