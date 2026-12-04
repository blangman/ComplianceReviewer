import "server-only";
import type { AppRole } from "@/lib/roles";
import { db } from "./client";

// Sign-in lives in Postgres (supabase/migrations/20261204010000_sign_in.sql): bcrypt password
// check, 10-failure lockout, session tokens stored only as SHA-256 hashes, audit events.

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: AppRole;
}

/** A refusal the user should see (the lockout). Wrong credentials return null instead. */
export class SignInError extends Error {}

export async function signIn(
  email: string,
  password: string,
): Promise<{ token: string; expiresAt: Date } | null> {
  const { data, error } = await db().rpc("sign_in", { p_email: email, p_password: password });
  if (error) {
    if (error.code === "42501") throw new SignInError(error.message);
    throw new Error(error.message);
  }
  const row = (data as { session_token: string; expires_at: string }[])[0];
  return row ? { token: row.session_token, expiresAt: new Date(row.expires_at) } : null;
}

export async function userForSession(token: string): Promise<SessionUser | null> {
  const { data, error } = await db().rpc("session_user_for", { p_token: token });
  if (error) throw new Error(error.message);
  return (data as SessionUser[])[0] ?? null;
}

export async function signOut(token: string): Promise<void> {
  const { error } = await db().rpc("sign_out", { p_token: token });
  if (error) throw new Error(error.message);
}
