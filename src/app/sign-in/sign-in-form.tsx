"use client";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { GoogleIcon } from "@/components/google-icon";
import { Button } from "@/components/ui/button";
import { signIn } from "@/lib/auth-client";

// After signing in or signing up, everyone lands on `next` (default: the workspace).
export default function SignInForm({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const google = async () => {
    setBusy(true);
    try { await signIn.social({ provider: "google", callbackURL: next, newUserCallbackURL: next }); } catch { setBusy(false); }
  };
  return (
    <div>
      <h1 className="text-[32px] leading-10 tracking-tight">Sign in to Grove</h1>
      <p className="mt-2 text-base text-muted-foreground">New here? An account is created the first time you sign in.</p>
      <Button variant="outline" className="mt-8 w-full gap-3" onClick={google} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <GoogleIcon />}Continue with Google
      </Button>
    </div>
  );
}
