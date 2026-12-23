import Link from "next/link";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { findUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { currentUser } from "@/lib/session";
import { Respond } from "./respond";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`);
  const { invites, nodes } = db();
  const inv = await invites.findOne({ _id: token });
  const node = inv && (await nodes.findOne({ _id: inv.nodeId }));
  const inviter = inv && (await findUser(inv.invitedBy));
  const ok = inv?.status === "pending" && node;
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[400px] flex-col justify-center px-6 py-10">
        <div>
          <div className="mb-12 flex items-center gap-2 font-display text-lg font-medium"><Logo />Grove</div>
          {ok ? (
            <>
              <p className="text-muted-foreground"><b className="text-foreground">{inviter?.name ?? "Someone"}</b> invited you to {inv.role === "editor" ? "edit" : "view"}</p>
              <h1 className="mt-2 break-words text-[32px] leading-10 tracking-tight">{node.name}</h1>
              <p className="mb-8 mt-2 text-sm text-muted-foreground">{node.type === "folder" ? "Folder" : "Note"} · signed in as {user.email}</p>
              <Respond token={token} />
            </>
          ) : (
            <>
              <h1 className="text-[32px] leading-10 tracking-tight">Invitation unavailable</h1>
              <p className="mb-6 mt-2 text-muted-foreground">{inv && inv.status !== "pending" ? `This invitation was already ${inv.status}.` : "This link is invalid or the item was deleted."}</p>
              <Button asChild variant="outline"><Link href="/app">Go to workspace</Link></Button>
            </>
          )}
        </div>
    </main>
  );
}
