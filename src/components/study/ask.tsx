"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { Turn } from "@/lib/study/types";
import { toast } from "../ui";

export function Ask({ id }: { id: string }) {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const question = q.trim();
    if (!question || busy) return;
    const messages: Turn[] = [...turns, { role: "user", content: question }];
    setTurns(messages); setQ(""); setBusy(true);
    try {
      const r = await fetch(`/api/nodes/${id}/study/ask`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
      if (!r.ok || !r.body) throw new Error((await r.text()) || "Something went wrong");
      const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
      let text = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += value;
        setTurns([...messages, { role: "assistant", content: text }]);
      }
      if (!text) throw new Error("The AI returned nothing. Try again.");
    } catch (e) {
      toast.error((e as Error).message);
      setTurns(turns); setQ(question); // give the question back
    } finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-full flex-col gap-3 p-1">
      <div className="flex-1 space-y-3" aria-live="polite">
        {!turns.length && <p className="text-sm text-muted-foreground">Ask anything about this page.</p>}
        {turns.map((t, i) => <p key={i} className={t.role === "user" ? "ml-8 whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-sm" : "whitespace-pre-wrap text-sm leading-6"}>{t.content}</p>)}
        {busy && turns.at(-1)?.role === "user" && <p className="text-sm text-muted-foreground">Thinking…</p>}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="space-y-2">
        <Textarea value={q} onChange={(e) => setQ(e.target.value)} placeholder="Your question" aria-label="Your question" maxLength={4000} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
        <Button type="submit" className="w-full" disabled={busy || !q.trim()}>Ask</Button>
      </form>
    </div>
  );
}
