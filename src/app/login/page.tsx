import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { homeFor } from "@/lib/roles";
import { optionalUser } from "@/lib/session";
import { SignInForm } from "./sign-in-form";

export const metadata = { title: "Sign in · ClearPath Review" };

const steps = [
  ["Submit", "Structured intake: product, channel, source, partner and launch date."],
  ["Pre-screen", "Rules, then Claude, flag likely issues with the exact quote, rule and fix."],
  ["Route", "A risk score sends each ad to the fast lane, standard or senior queue."],
  ["Decide", "Reviewers approve, request changes or reject. Every step is logged."],
];

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="grid items-start gap-12 py-6 lg:grid-cols-[1fr_420px]">
      <section className="flex max-w-xl flex-col gap-6">
        <div className="flex flex-col gap-3">
          <p className="text-muted-foreground font-mono text-xs tracking-wide uppercase">
            ClearPath Financial · Marketing compliance
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">ClearPath Review</h1>
          <p className="text-muted-foreground text-lg leading-8">
            Replaces the spreadsheet and the email threads: structured intake, an AI pre-screen that
            points at the exact words, risk-based routing, and a full audit trail.{" "}
            <span className="text-foreground">The AI flags; reviewers decide.</span>
          </p>
        </div>
        <ol className="grid gap-3 sm:grid-cols-2">
          {steps.map(([title, body], i) => (
            <li key={title} className="bg-background rounded-xl border p-4">
              <p className="text-muted-foreground font-mono text-xs">0{i + 1}</p>
              <h2 className="mt-1 text-sm font-medium">{title}</h2>
              <p className="text-muted-foreground mt-1 text-sm leading-6">{body}</p>
            </li>
          ))}
        </ol>
      </section>
      <Suspense fallback={<Skeleton className="h-[520px] w-full rounded-xl" />}>
        <SignIn searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function SignIn({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [me, sp] = await Promise.all([optionalUser(), searchParams]);
  if (me) redirect(homeFor(me.role));
  const next = typeof sp.next === "string" ? sp.next : "";
  return <SignInForm next={next} />;
}
