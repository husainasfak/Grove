import { headers } from "next/headers";
import { auth } from "./auth";

export async function currentUser() {
  const s = await auth.api.getSession({ headers: await headers() });
  return s?.user ? { id: s.user.id, name: s.user.name, email: s.user.email, image: s.user.image ?? null } : null;
}

export async function requireUser() {
  const u = await currentUser();
  if (!u) throw new Response("Unauthorized", { status: 401 });
  return u;
}

/** Wrap a route handler: maps thrown Responses to replies. */
export const api = <A extends unknown[]>(fn: (...a: A) => Promise<unknown>) => async (...a: A) => {
  try {
    const r = await fn(...a);
    return r instanceof Response ? r : Response.json(r ?? { ok: true });
  } catch (e) {
    if (e instanceof Response) return e;
    console.error(e);
    return new Response("Server error", { status: 500 });
  }
};
export const fail = (msg: string, status = 400) => new Response(msg, { status });
