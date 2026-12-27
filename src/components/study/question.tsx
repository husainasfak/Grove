"use client";
import { useState } from "react";
import { motion } from "motion/react";
import { CheckCircle2, Eye, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import type { Graded, Question } from "@/lib/study/types";
import { cn } from "@/lib/utils";
import { call, toast } from "../ui";

/** One question of any type: answer it, see the result. Used by Practice and Summarize. */
export function QuestionCard({ id, q, n, onResult }: { id: string; q: Question; n: number; onResult?: (r: Graded) => void }) {
  const [text, setText] = useState("");
  const [picked, setPicked] = useState("");
  const [back, setBack] = useState<string | null>(null);
  const [result, setResult] = useState<Graded | null>(q.result ?? null);
  const [busy, setBusy] = useState(false);

  const post = async <T,>(body: object, done: (r: T) => void) => {
    setBusy(true);
    try { done(await call<T>(`/api/nodes/${id}/study/grade`, "POST", { cardId: q.id, ...body })); }
    catch (e) { toast.error((e as Error).message); }
    finally { setBusy(false); }
  };
  const send = (body: object) => post<Graded>(body, (r) => { setResult(r); onResult?.(r); });

  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0, x: result && !result.correct && picked ? [0, -8, 8, -4, 4, 0] : 0 }} transition={{ duration: 0.3, delay: result ? 0 : Math.min(n - 1, 5) * 0.05 }}>
      <Card className={cn("space-y-3 rounded-2xl p-4 transition-colors", result && (result.correct ? "border-brand/50" : "border-destructive/50"))}>
        <div className="flex items-start gap-3">
          <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand/15 text-xs font-medium text-brand">{n}</span>
          <p className="pt-0.5 font-medium leading-6">{q.question}</p>
        </div>

        {q.type === "mcq" && q.choices?.map((c, i) => {
          const correct = result?.answer === c, wrong = !!result && !correct && picked === c;
          return (
            <Button key={c} variant="outline" disabled={busy || !!result} onClick={() => { setPicked(c); void send({ answer: c }); }} className={cn("h-auto w-full justify-start gap-3 whitespace-normal rounded-xl py-2.5 text-left hover:border-brand hover:bg-brand/10", correct && "border-brand bg-brand/15 disabled:opacity-100", wrong && "border-destructive bg-destructive/15 disabled:opacity-100")}>
              <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-xs">{correct ? <CheckCircle2 className="text-brand" /> : wrong ? <XCircle className="text-destructive" /> : "ABCD"[i]}</span>
              {c}
            </Button>
          );
        })}

        {(q.type === "short" || q.type === "explain") && !result && <>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Your answer" aria-label="Your answer" maxLength={4000} className="min-h-24 rounded-xl" />
          <Button className="rounded-full" disabled={busy || !text.trim()} onClick={() => send({ answer: text })}>{busy ? <><Loader2 className="animate-spin" />Checking…</> : "Check my answer"}</Button>
        </>}

        {q.type === "flashcard" && !result && (back === null
          ? <Button variant="outline" className="h-24 w-full rounded-xl border-dashed" disabled={busy} onClick={() => post<{ answer: string }>({}, (r) => setBack(r.answer))}><Eye />Tap to flip</Button>
          : <motion.div initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} className="space-y-3">
            <p className="whitespace-pre-wrap rounded-xl bg-brand/10 p-4 text-center">{back}</p>
            <div className="grid grid-cols-2 gap-2">
              <Button className="rounded-full" disabled={busy} onClick={() => send({ correct: true })}><CheckCircle2 />I knew it</Button>
              <Button variant="outline" className="rounded-full" disabled={busy} onClick={() => send({ correct: false })}><XCircle />I missed it</Button>
            </div>
          </motion.div>)}

        {result && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} role="status" className={cn("space-y-1 rounded-xl p-3 text-sm", result.correct ? "bg-brand/10" : "bg-destructive/10")}>
          <p className={cn("flex items-center gap-2 font-medium", result.correct ? "text-brand" : "text-destructive")}>{result.correct ? <><CheckCircle2 size={16} />Correct</> : <><XCircle size={16} />Not quite. It will come back in Summarize.</>}</p>
          {result.feedback && <p>{result.feedback}</p>}
          {q.type !== "mcq" && <p className="whitespace-pre-wrap text-muted-foreground">Answer: {result.answer}</p>}
        </motion.div>}
      </Card>
    </motion.div>
  );
}
