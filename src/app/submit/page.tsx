import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { listPartners } from "@/lib/db/submissions";
import { canSubmit } from "@/lib/roles";
import { currentUser } from "@/lib/session";
import { SubmitForm } from "./submit-form";

export const metadata = { title: "Submit an ad · ClearPath Review" };

export default function SubmitPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Submit an ad for review</h1>
        <p className="text-muted-foreground text-sm">
          Paste the final copy exactly as it will run, including disclosures and footers. Reviewers
          approve the words you submit, so anything added later needs a new review.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[560px] w-full rounded-xl" />}>
        <SubmitFormLoader />
      </Suspense>
    </div>
  );
}

async function SubmitFormLoader() {
  const [me, partners] = await Promise.all([currentUser(), listPartners()]);
  if (!canSubmit(me.role)) {
    return (
      <div className="bg-background rounded-xl border p-6 text-sm">
        Only marketers submit ads. You&apos;re signed in as <strong>{me.name}</strong>; reviewers
        work from the review queue.
      </div>
    );
  }
  return (
    <SubmitForm
      partners={partners
        .filter((p) => p.kind === "affiliate" && p.status === "active")
        .map((p) => ({ id: p.id, name: p.name }))}
    />
  );
}
