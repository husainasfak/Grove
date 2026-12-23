"use client";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { call } from "@/components/ui";

export function Respond({ token }: { token: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go(accept: boolean) {
    setBusy(true);
    try {
      const { nodeId } = await call<{ nodeId: string }>(`/api/invites/${token}`, "POST", { accept });
      location.href = accept ? `/app/${nodeId}` : "/app";
    } catch (e) { setErr((e as Error).message); setBusy(false); }
  }
  return (
    <>
      <div className="flex gap-2"><Button className="flex-1" disabled={busy} onClick={() => go(true)}>Join</Button><Button variant="outline" className="flex-1" disabled={busy} onClick={() => go(false)}>Not now</Button></div>
      {err && <p className="mt-3 text-sm text-destructive">{err}</p>}
    </>
  );
}
