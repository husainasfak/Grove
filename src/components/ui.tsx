"use client";
import type { ComponentProps } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export { toast } from "sonner";

const palette = ["#b8a4f5", "#8fc4f0", "#f09a80", "#c6e68a", "#f0b46a", "#e08fb4", "#7fe0d0", "#e3d36b"];
export const colorOf = (s: string) => palette[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length];

export function UserAvatar({ name, id, image, size = 24, className }: { name: string; id: string; image?: string | null; size?: number; className?: string }) {
  return (
    <Avatar title={name} className={cn("shrink-0 ring-2 ring-background", className)} style={{ width: size, height: size }}>
      {image && <AvatarImage src={image} alt={name} referrerPolicy="no-referrer" />}
      <AvatarFallback className="font-medium text-background" style={{ background: colorOf(id), fontSize: size * 0.42 }}>{name.trim()[0]?.toUpperCase() || "?"}</AvatarFallback>
    </Avatar>
  );
}

/** Ghost icon button with a tooltip. */
export function IconBtn({ label, className, children, ...p }: { label: string } & ComponentProps<typeof Button>) {
  return (
    <Tooltip>
      <TooltipTrigger asChild><Button variant="ghost" size="icon" aria-label={label} className={cn("size-8 text-muted-foreground", className)} {...p}>{children}</Button></TooltipTrigger>
      <TooltipContent className="[@media(hover:none)]:hidden">{label}</TooltipContent>
    </Tooltip>
  );
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });
export function ago(d: string | Date) {
  const s = (new Date(d).getTime() - Date.now()) / 1000;
  const units: [Intl.RelativeTimeFormatUnit, number][] = [["day", 86400], ["hour", 3600], ["minute", 60]];
  for (const [u, n] of units) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
  return "just now";
}

export async function call<T = unknown>(url: string, method = "GET", body?: unknown): Promise<T> {
  const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  if (!r.ok) throw new Error((await r.text()) || "Something went wrong");
  return r.json();
}
