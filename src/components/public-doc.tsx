"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";

const Editor = dynamic(() => import("./editor"), { ssr: false, loading: () => <Skeleton className="h-4 w-2/3" /> });

/** Read-only page for a note published with a public link. No workspace, no sign-in; the realtime server only lets this token read this note. */
export function PublicDoc({ id, name, token }: { id: string; name: string; token: string }) {
  const [guest] = useState(() => ({ id: "guest-" + Math.random().toString(36).slice(2, 8), name: "Guest", email: "", image: null }));
  return (
    <div className="min-h-svh">
      <header className="flex h-12 items-center justify-between px-4 md:px-6">
        <Link href="/" className="font-display text-xl font-semibold tracking-tight">Grove</Link>
        <span className="text-sm text-muted-foreground">Read only</span>
      </header>
      <main className="mx-auto max-w-[900px] px-4 pb-40 pt-8 sm:px-6 md:px-8 md:pt-12">
        <h1 className="mb-8 font-display text-[32px] font-medium leading-10 tracking-tight md:text-[44px] md:leading-[52px]">{name}</h1>
        <Editor docId={id} user={guest} readOnly onReady={() => {}} publicToken={token} />
      </main>
    </div>
  );
}
