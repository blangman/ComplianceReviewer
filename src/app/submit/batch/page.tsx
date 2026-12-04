import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { listPartners } from "@/lib/db/submissions";
import { canSubmit } from "@/lib/roles";
import { currentUser } from "@/lib/session";
import { BatchForm } from "./batch-form";

export const metadata = { title: "Submit a batch · ClearPath Review" };

export default function BatchPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <Link href="/submit" className="text-muted-foreground text-sm hover:underline">
          ← Submit one ad
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Submit a batch of ads</h1>
        <p className="text-muted-foreground text-sm">
          For a campaign with several pieces: enter the shared details once, then add each ad or
          import them from a CSV. Paste final copy exactly as it will run.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[720px] w-full rounded-xl" />}>
        <Loader />
      </Suspense>
    </div>
  );
}

async function Loader() {
  const [me, partners] = await Promise.all([currentUser(), listPartners()]);
  if (!canSubmit(me.role)) {
    return (
      <div className="bg-background rounded-xl border p-6 text-sm">
        Only marketers submit ads. You&apos;re signed in as <strong>{me.name}</strong>.
      </div>
    );
  }
  return (
    <BatchForm
      partners={partners
        .filter((p) => p.kind === "affiliate" && p.status === "active")
        .map((p) => ({ id: p.id, name: p.name }))}
    />
  );
}
