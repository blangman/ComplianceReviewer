import { connection } from "next/server";
import { Suspense } from "react";
import { SubmissionTable } from "@/components/submission-table";
import { Skeleton } from "@/components/ui/skeleton";
import { listPartners, listSubmissions } from "@/lib/db/submissions";
import { currentUser } from "@/lib/session";
import { assessLaunchRisk, compareQueueItems } from "@/lib/workflow/launch-risk";
import { parseQueueFilters, ROUTES } from "@/lib/workflow/queue-filters";
import { PRODUCT_LABEL, ROUTE_LABEL, STATUS_LABEL, STATUSES } from "@/lib/labels";
import { PRODUCTS } from "@/lib/prescreen/types";

export const metadata = { title: "Review queue · ClearPath Review" };


type Search = Record<string, string | string[] | undefined>;

export default function QueuePage({ searchParams }: PageProps<"/queue">) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Review queue</h1>
        <p className="text-muted-foreground text-sm">
          Overdue first, then at risk of missing launch, then by due time. Reviews are due by 5 PM
          ET the business day before launch.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Queue({ searchParams }: { searchParams: Promise<Search> }) {
  await connection();
  const sp = await searchParams;
  const { status, filters } = parseQueueFilters(sp);
  const me = await currentUser();
  filters.excludeSubmitterId = me.id; // never review your own work
  const [unsorted, partners] = await Promise.all([listSubmissions(filters), listPartners()]);
  const now = new Date();
  const rows = unsorted
    .map((s) => {
      const dueAt = new Date(s.due_at ?? s.created_at);
      return {
        s,
        item: {
          dueAt,
          riskScore: s.risk_score,
          launch: assessLaunchRisk({ dueAt, now, route: s.route, status: s.status }),
        },
      };
    })
    .sort((a, b) => compareQueueItems(a.item, b.item))
    .map((x) => x.s);

  return (
    <div className="flex flex-col gap-4">
      <form className="flex flex-wrap items-end gap-3 text-sm" action="/queue">
        <Filter name="status" label="Status" value={status}>
          <option value="open">Needs review</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
          <option value="all">All</option>
        </Filter>
        <Filter name="route" label="Route" value={filters.route ?? ""}>
          <option value="">Any route</option>
          {ROUTES.map((r) => (
            <option key={r} value={r}>
              {ROUTE_LABEL[r]}
            </option>
          ))}
        </Filter>
        <Filter name="product" label="Product" value={filters.product ?? ""}>
          <option value="">Any product</option>
          {PRODUCTS.map((p) => (
            <option key={p} value={p}>
              {PRODUCT_LABEL[p]}
            </option>
          ))}
        </Filter>
        <Filter name="partner" label="Partner" value={filters.partnerId ?? ""}>
          <option value="">Any partner</option>
          {partners.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Filter>
        <button
          type="submit"
          className="bg-primary text-primary-foreground hover:bg-primary/85 h-8 rounded-lg px-3 font-medium"
        >
          Apply
        </button>
        <span className="text-muted-foreground ml-auto self-center">
          {rows.length} {rows.length === 1 ? "ad" : "ads"}
        </span>
        <a
          href={`/queue/export?${exportQuery(sp)}`}
          download
          className="border-input hover:bg-muted inline-flex h-8 items-center rounded-lg border px-3 font-medium"
        >
          Export CSV
        </a>
      </form>
      <SubmissionTable
        rows={rows}
        now={now}
        empty="Nothing here. The queue is clear for these filters."
      />
    </div>
  );
}

/** The current filters as a query string, so the export downloads what's on screen. */
function exportQuery(sp: Search): string {
  const q = new URLSearchParams();
  for (const k of ["status", "route", "product", "partner"]) {
    const v = sp[k];
    const first = Array.isArray(v) ? v[0] : v;
    if (first) q.set(k, first);
  }
  return q.toString();
}

function Filter({
  name,
  label,
  value,
  children,
}: {
  name: string;
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-muted-foreground text-xs">{label}</span>
      <select
        name={name}
        defaultValue={value}
        className="border-input bg-background h-8 rounded-lg border px-2"
      >
        {children}
      </select>
    </label>
  );
}
