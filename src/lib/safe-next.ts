// Only same-site paths are allowed after sign-in (no other host, no "//evil.com", no backslash tricks).
export function safeNext(next: string | null | undefined, fallback = "/app"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
