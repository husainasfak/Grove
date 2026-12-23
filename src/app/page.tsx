import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { currentUser } from "@/lib/session";

export default async function Home() {
  if (await currentUser()) redirect("/app");
  return (
    <main className="mx-auto flex min-h-dvh max-w-5xl flex-col px-6">
      <header className="flex h-16 items-center justify-between">
        <span className="flex items-center gap-2 font-display text-lg font-medium"><Logo />Grove</span>
        <Button asChild variant="outline" size="sm"><Link href="/sign-in">Sign in</Link></Button>
      </header>
      <section className="my-auto pb-24">
        <h1 className="font-display text-[40px] font-medium leading-[44px] tracking-tight md:text-[56px] md:leading-[60px]">Grove</h1>
        <p className="mt-4 max-w-md text-base text-muted-foreground">A simple place for your notes.</p>
        <Button asChild size="lg" className="mt-8"><Link href="/sign-in">Get started</Link></Button>
      </section>
    </main>
  );
}
