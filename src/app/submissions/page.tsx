import Link from "next/link";
import { Suspense } from "react";
import { SubmissionTable } from "@/components/submission-table";
import { buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { listSubmissions } from "@/lib/db/submissions";
import { currentUser } from "@/lib/session";

export const metadata = { title: "My submissions · ClearPath Review" };

export default function MySubmissionsPage({ searchParams }: PageProps<"/submissions">) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My submissions</h1>
          <p className="text-muted-foreground text-sm">
            Everything you&apos;ve sent to compliance, with status and approval codes.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/submit/batch" className={buttonVariants({ variant: "outline" })}>
            Submit a batch
          </Link>
          <Link href="/submit" className={buttonVariants()}>
            Submit an ad
          </Link>
        </div>
      </div>
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
        <Mine searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Mine({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [me, sp] = await Promise.all([currentUser(), searchParams]);
  const rows = await listSubmissions({ submitterId: me.id });
  const needsAction = rows.filter((r) => r.status === "changes_requested");
  return (
    <div className="flex flex-col gap-4">
      {sp.welcome && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Welcome, {me.name}. Your account can submit ads for review. If you&apos;re on the
          compliance team, ask an admin to give you reviewer access.
        </p>
      )}
      {needsAction.length > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {needsAction.length === 1 ? "One ad needs" : `${needsAction.length} ads need`} changes
          before it can be approved. Open it to see the reviewer&apos;s comments and resubmit.
        </p>
      )}
      <SubmissionTable
        rows={rows}
        now={new Date()}
        empty="You haven't submitted any ads yet."
      />
    </div>
  );
}
