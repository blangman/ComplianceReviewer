import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { userForSession, type SessionUser } from "@/lib/db/auth";

export type { SessionUser };

// The cookie holds a random token; the database holds only its hash and decides whether it is
// still valid (not expired, not signed out). Every page and action checks it here.
export const SESSION_COOKIE = "cp_session";

/** The signed-in user, or null. Checked against the database once per request. */
export const optionalUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  return userForSession(token);
});

/** The signed-in user; sends anyone else to the sign-in page. */
export async function currentUser(): Promise<SessionUser> {
  const user = await optionalUser();
  if (!user) redirect("/login");
  return user;
}
