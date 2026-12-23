import { redirect } from "next/navigation";
import { Shell } from "@/components/shell";
import { currentUser } from "@/lib/session";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/signin");
  return <Shell user={user}>{children}</Shell>;
}
