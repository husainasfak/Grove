import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { PublicDoc } from "@/components/public-doc";

const find = (token: string) => db().nodes.findOne({ publicToken: token, type: "doc", deletedAt: { $exists: false } }, { projection: { name: 1 } });

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const n = await find((await params).token);
  return { title: n?.name ?? "Not found", robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const n = await find(token);
  if (!n) notFound();
  return <PublicDoc id={n._id} name={n.name} token={token} />;
}
