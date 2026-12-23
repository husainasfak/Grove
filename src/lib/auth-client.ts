import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient(); // same-origin

export const { signIn, signOut, useSession } = authClient;
