import Link from "next/link";
import { Suspense } from "react";
import { SubmissionTable } from "@/components/submission-table";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listSubmissions } from "@/lib/db/submissions";
import { currentPersona } from "@/lib/session";

export const metadata = { title: "My submissions · ClearPath Review" };

export default function MySubmissionsPage() {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My submissions</h1>
          <p className="text-muted-foreground text-sm">
            Everything you&apos;ve sent to compliance, with status and approval codes.
          </p>
        </div>
        <Link href="/submit" className={buttonVariants()}>
          Submit an ad
        </Link>
      </div>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <Mine />
      </Suspense>
    </div>
  );
}

async function Mine() {
  const me = await currentPersona();
  const rows = await listSubmissions({ submitterId: me.id });
  const needsAction = rows.filter((r) => r.status === "changes_requested");
  return (
    <div className="flex flex-col gap-4">
      {needsAction.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {needsAction.length === 1 ? "One ad needs" : `${needsAction.length} ads need`} changes
          before it can be approved. Open it to see the reviewer&apos;s comments and resubmit.
        </p>
      )}
      <SubmissionTable
        rows={rows}
        now={new Date()}
        empty={`${me.name} hasn't submitted anything yet. Switch to Maya or Leo to see marketer submissions.`}
      />
    </div>
  );
}
