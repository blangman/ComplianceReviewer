import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { homeFor } from "@/lib/roles";
import { optionalUser } from "@/lib/session";
import { SignUpForm } from "./sign-up-form";

export const metadata = { title: "Create an account · ClearPath Review" };

export default function SignUpPage() {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-6 py-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Create an account</h1>
        <p className="text-muted-foreground text-sm leading-6">
          New accounts can submit ads for review. Reviewer access is granted by a compliance admin,
          so nobody approves ads without being given that job.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[380px] w-full rounded-xl" />}>
        <SignUp />
      </Suspense>
      <p className="text-muted-foreground text-sm">
        Already have an account?{" "}
        <Link href="/login" className="text-foreground font-medium hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}

async function SignUp() {
  const me = await optionalUser();
  if (me) redirect(homeFor(me.role));
  return <SignUpForm />;
}
