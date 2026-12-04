"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { signIn, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, ROLE_LABEL } from "@/lib/roles";

export function SignInForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signIn, {});
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const err = state.fieldErrors ?? {};

  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="bg-background flex flex-col gap-4 rounded-xl border p-6">
        <h2 className="text-lg font-semibold tracking-tight">Sign in</h2>
        <input type="hidden" name="next" value={next} />
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="email">Work email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={!!err.email}
          />
          {err.email && <p className="text-destructive text-xs">{err.email}</p>}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={!!err.password}
          />
          {err.password && <p className="text-destructive text-xs">{err.password}</p>}
        </div>
        {state.error && (
          <p role="alert" className="text-destructive text-sm">
            {state.error}
          </p>
        )}
        <Button type="submit" disabled={pending} className="h-9">
          {pending ? "Signing in…" : "Sign in"}
        </Button>
        <p className="text-muted-foreground text-center text-sm">
          New here?{" "}
          <Link href="/signup" className="text-foreground font-medium hover:underline">
            Create an account
          </Link>
        </p>
      </form>

      <section className="bg-background rounded-xl border">
        <div className="border-b px-5 py-3">
          <h2 className="text-sm font-medium">Demo accounts</h2>
          <p className="text-muted-foreground text-xs">
            Fictional staff. Password for each: <span className="font-mono">{DEMO_PASSWORD}</span>.
            Choose one to fill the form.
          </p>
        </div>
        <ul className="divide-y">
          {DEMO_ACCOUNTS.map((a) => (
            <li key={a.email}>
              <button
                type="button"
                onClick={() => {
                  setEmail(a.email);
                  setPassword(DEMO_PASSWORD);
                }}
                className="hover:bg-muted/60 flex w-full items-center justify-between gap-3 px-5 py-2.5 text-left text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-muted-foreground text-xs">{a.email}</span>
                </span>
                <span className="text-muted-foreground text-right text-xs">
                  {ROLE_LABEL[a.role]}
                  <br />
                  {a.does}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
