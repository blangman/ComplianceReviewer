import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { formatDate, formatDateTime } from "@/components/badges";
import { SubmissionTable } from "@/components/submission-table";
import { Skeleton } from "@/components/ui/skeleton";
import { getBatch } from "@/lib/db/submissions";
import { PRODUCT_LABEL, STATUS_LABEL, STATUSES } from "@/lib/labels";
import { canReview } from "@/lib/roles";
import { currentUser } from "@/lib/session";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function BatchPage({ params, searchParams }: PageProps<"/batches/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[480px] w-full rounded-xl" />}>
      <Batch params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Batch({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, currentUser()]);
  if (!UUID.test(id)) notFound();
  const detail = await getBatch(id);
  if (!detail) notFound();
  const { batch, submissions: rows } = detail;
  // Submitters see their own batches; reviewers and admins see any.
  if (batch.submitter_id !== me.id && !canReview(me.role) && me.role !== "admin") notFound();

  const first = rows[0];
  const counts = STATUSES.map((s) => [s, rows.filter((r) => r.status === s).length] as const)
    .filter(([, n]) => n > 0)
    .map(([s, n]) => `${n} ${STATUS_LABEL[s].toLowerCase()}`);
  const mine = batch.submitter_id === me.id;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={mine ? "/submissions" : "/queue"}
          className="text-muted-foreground w-fit text-sm hover:underline"
        >
          ← {mine ? "My submissions" : "Review queue"}
        </Link>
        <p className="text-muted-foreground font-mono text-xs uppercase">Batch</p>
        <h1 className="text-2xl font-semibold tracking-tight">{batch.name}</h1>
        <p className="text-muted-foreground text-sm">
          {rows.length} {rows.length === 1 ? "ad" : "ads"}
          {first && ` · ${PRODUCT_LABEL[first.product]}`}
          {first &&
            ` · ${first.source === "affiliate" ? (first.partner?.name ?? "Affiliate") : "In-house"}`}
          {first?.launch_date && ` · launches ${formatDate(`${first.launch_date}T12:00:00Z`)}`} ·
          submitted by {first?.submitter.name} {formatDateTime(batch.created_at)}
        </p>
        <p className="text-sm">{counts.join(" · ")}</p>
      </div>

      {sp.created && (
        <p className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          Submitted {rows.length} {rows.length === 1 ? "ad" : "ads"}. Each one is reviewed on its
          own, so some may be approved while others need changes. Open an ad to see its decision and
          comments.
        </p>
      )}

      <SubmissionTable rows={rows} now={new Date()} empty="This batch has no ads." />
    </div>
  );
}
