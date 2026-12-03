import { Badge } from "@/components/ui/badge";
import { dueState } from "@/lib/dates";
import { ROUTE_LABEL, STATUS_LABEL, type SubmissionStatus } from "@/lib/labels";
import type { Route } from "@/lib/prescreen/types";
import { cn } from "@/lib/utils";

const STATUS_STYLE: Record<SubmissionStatus, string> = {
  submitted: "bg-sky-50 text-sky-800 border-sky-200",
  in_review: "bg-violet-50 text-violet-800 border-violet-200",
  changes_requested: "bg-amber-50 text-amber-900 border-amber-200",
  approved: "bg-emerald-50 text-emerald-800 border-emerald-200",
  rejected: "bg-red-50 text-red-800 border-red-200",
};

export function StatusBadge({ status }: { status: SubmissionStatus }) {
  return (
    <Badge variant="outline" className={cn(STATUS_STYLE[status])}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

const ROUTE_STYLE: Record<Route, string> = {
  fast_lane: "bg-emerald-50 text-emerald-800 border-emerald-200",
  standard: "bg-slate-50 text-slate-700 border-slate-200",
  senior: "bg-rose-50 text-rose-800 border-rose-200",
};

export function RouteBadge({ route }: { route: Route | null }) {
  if (!route) return <span className="text-muted-foreground text-xs">Not routed</span>;
  return (
    <Badge variant="outline" className={cn(ROUTE_STYLE[route])}>
      {ROUTE_LABEL[route]}
    </Badge>
  );
}

const fmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "America/New_York",
});
const fmtTime = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "America/New_York",
});

export const formatDate = (iso: string) => fmt.format(new Date(iso));
export const formatDateTime = (iso: string) => fmtTime.format(new Date(iso));

/** Call only from request-time components (it reads the clock). */
export function DueBadge({
  dueAt,
  status,
  now,
}: {
  dueAt: string | null;
  status: SubmissionStatus;
  now: Date;
}) {
  if (!dueAt) return <span className="text-muted-foreground">—</span>;
  const done = status === "approved" || status === "rejected";
  const state = done ? "ok" : dueState(new Date(dueAt), now);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={cn(state === "overdue" && "font-medium text-red-700")}>
        {formatDate(dueAt)}
      </span>
      {state === "overdue" && (
        <Badge variant="outline" className="border-red-200 bg-red-50 text-red-800">
          Overdue
        </Badge>
      )}
      {state === "due_soon" && (
        <Badge variant="outline" className="border-amber-200 bg-amber-50 text-amber-900">
          Due soon
        </Badge>
      )}
    </span>
  );
}
