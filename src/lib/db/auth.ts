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

/** Creates a marketer account and signs it in. Validation and duplicates raise SignInError. */
export async function signUp(
  name: string,
  email: string,
  password: string,
): Promise<{ token: string; expiresAt: Date }> {
  const { data, error } = await db().rpc("sign_up", {
    p_name: name,
    p_email: email,
    p_password: password,
  });
  if (error) {
    if (error.code === "22023" || error.code === "42501") throw new SignInError(error.message);
    throw new Error(error.message);
  }
  const row = (data as { session_token: string; expires_at: string }[])[0];
  if (!row) throw new Error("sign_up returned no session");
  return { token: row.session_token, expiresAt: new Date(row.expires_at) };
}

export interface UserRow extends SessionUser {
  created_at: string;
}

export async function listUsers(): Promise<UserRow[]> {
  const { data, error } = await db()
    .from("app_users")
    .select("id, name, email, role, created_at")
    .order("created_at");
  if (error) throw new Error(error.message);
  return data as UserRow[];
}

/** Admin only, never your own role or a demo account's: enforced by set_user_role. */
export async function setUserRole(adminId: string, userId: string, role: AppRole): Promise<void> {
  const { error } = await db().rpc("set_user_role", {
    p_admin_id: adminId,
    p_user_id: userId,
    p_role: role,
  });
  if (error) {
    if (error.code === "22023" || error.code === "42501") throw new SignInError(error.message);
    throw new Error(error.message);
  }
}

export const isDemoAccount = (id: string) => /^00000000-0000-4000-8000-00000000000\d$/.test(id);
