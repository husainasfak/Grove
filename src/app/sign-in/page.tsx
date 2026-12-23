import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { safeNext } from "@/lib/safe-next";
import { currentUser } from "@/lib/session";
import SignInForm from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in — Grove", robots: { index: false, follow: false } };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const next = safeNext((await searchParams).next);
  if (await currentUser()) redirect(next); // already signed in
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center px-6 py-10">
      <Link href="/" className="mb-12 flex items-center gap-2 font-display text-lg font-medium"><Logo />Grove</Link>
      <SignInForm next={next} />
    </main>
  );
}
