import { NextResponse, type NextRequest } from "next/server";
import { formatDue } from "@/components/badges";
import { toCsv } from "@/lib/csv";
import { getExportExtras, listSubmissions } from "@/lib/db/submissions";
import {
  CHANNEL_LABEL,
  DECISION_LABEL,
  PRODUCT_LABEL,
  ROUTE_LABEL,
  SOURCE_LABEL,
  STATUS_LABEL,
} from "@/lib/labels";
import { canReview } from "@/lib/roles";
import { optionalUser } from "@/lib/session";
import { assessLaunchRisk, compareQueueItems } from "@/lib/workflow/launch-risk";
import { parseQueueFilters } from "@/lib/workflow/queue-filters";

const LAUNCH_LABEL = {
  overdue: "Overdue",
  at_risk: "At risk",
  on_track: "On track",
  done: "Decided",
};

/** The review queue as CSV, with the same filters, visibility and order as the page. */
export async function GET(request: NextRequest) {
  const me = await optionalUser();
  if (!me) return NextResponse.redirect(new URL("/login?next=/queue", request.url));
  if (!canReview(me.role) && me.role !== "admin") {
    return new NextResponse("Only reviewers and admins can export the queue.", { status: 403 });
  }

  const { filters } = parseQueueFilters(Object.fromEntries(request.nextUrl.searchParams));
  filters.excludeSubmitterId = me.id;
  const now = new Date();
  const subs = (await listSubmissions(filters))
    .map((s) => {
      const dueAt = new Date(s.due_at ?? s.created_at);
      const launch = assessLaunchRisk({ dueAt, now, route: s.route, status: s.status });
      return { s, launch, item: { dueAt, riskScore: s.risk_score, launch } };
    })
    .sort((a, b) => compareQueueItems(a.item, b.item));
  const extras = await getExportExtras(subs.map((x) => x.s));

  const iso = (v: string | null | undefined) => (v ? v.slice(0, 10) : "");
  const header = [
    "Title",
    "Status",
    "Queue",
    "Risk score",
    "Product",
    "Channel",
    "Source",
    "Partner",
    "Submitted by",
    "Submitted",
    "Launch date",
    "Review due (ET)",
    "Deadline",
    "Reviewer",
    "Version",
    "Open flags",
    "Accepted flags",
    "Dismissed flags",
    "High-severity flags (not dismissed)",
    "Latest decision",
    "Decided by",
    "Decided",
    "Approval code",
    "Link",
  ];
  const rows = subs.map(({ s, launch }) => {
    const e = extras.get(s.id)!;
    return [
      s.title,
      STATUS_LABEL[s.status],
      s.route ? ROUTE_LABEL[s.route] : "Not routed",
      s.risk_score,
      PRODUCT_LABEL[s.product],
      CHANNEL_LABEL[s.channel],
      SOURCE_LABEL[s.source],
      s.partner?.name ?? "",
      s.submitter.name,
      iso(s.created_at),
      s.launch_date ?? "",
      s.due_at ? formatDue(s.due_at) : "",
      LAUNCH_LABEL[launch.status],
      s.assignee?.name ?? "",
      s.current_version,
      e.flags.open,
      e.flags.accepted,
      e.flags.dismissed,
      e.flags.high,
      e.decision ? DECISION_LABEL[e.decision.kind] : "",
      e.decision?.reviewer ?? "",
      iso(e.decision?.created_at),
      s.approval_code ?? "",
      new URL(`/submissions/${s.id}`, request.url).toString(),
    ];
  });

  const date = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" });
  return new NextResponse(toCsv(header, rows), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clearpath-queue-${date}.csv"`,
      "Cache-Control": "private, no-store",
    },
  });
}
