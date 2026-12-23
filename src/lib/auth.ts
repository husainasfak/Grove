import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import { client } from "./db";

export const auth = betterAuth({
  database: mongodbAdapter(client.db()),
  // Session read from a signed cookie instead of a DB lookup on every page (revocation lags up to 5 min).
  session: { cookieCache: { enabled: true, maxAge: 5 * 60 } },
  // Google only, same as law-blog. The email API exists solely for the smoke test (AUTH_TEST_LOGIN=1).
  emailAndPassword: { enabled: process.env.AUTH_TEST_LOGIN === "1" },
  socialProviders: {
    google: { clientId: process.env.GOOGLE_CLIENT_ID as string, clientSecret: process.env.GOOGLE_CLIENT_SECRET as string },
  },
});

export async function findUser(id: string) {
  const u = await (await auth.$context).internalAdapter.findUserById(id);
  return { userId: id, name: u?.name ?? "Unknown", email: u?.email ?? "", image: u?.image ?? null };
}
