import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { assessLaunchRisk, type LaunchStatus } from "@/lib/workflow/launch-risk";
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

/** Overdue / At risk / On track for an open ad. Call only from request-time components. */
export function LaunchBadge({
  dueAt,
  status,
  route,
  now,
  showDate = true,
}: {
  dueAt: string | null;
  status: SubmissionStatus;
  route: Route | null;
  now: Date;
  showDate?: boolean;
}) {
  if (!dueAt) return <span className="text-muted-foreground">—</span>;
  const risk = assessLaunchRisk({ dueAt: new Date(dueAt), now, route, status });
  const style: Record<LaunchStatus, string> = {
    overdue: "border-red-200 bg-red-50 text-red-800",
    at_risk: "border-amber-200 bg-amber-50 text-amber-900",
    on_track: "border-slate-200 bg-slate-50 text-slate-700",
    done: "",
  };
  const text: Record<LaunchStatus, string> = {
    overdue: "Overdue",
    at_risk: "At risk",
    on_track: "On track",
    done: "",
  };
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1 whitespace-nowrap">
      {showDate && (
        <span className={cn(risk.status === "overdue" && "font-medium text-red-700")}>
          {formatDue(dueAt)}
        </span>
      )}
      {risk.status !== "done" && (
        <Tooltip>
          <TooltipTrigger render={<span className="relative z-10" />}>
            <Badge variant="outline" className={style[risk.status]}>
              {text[risk.status]}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>{risk.label}</TooltipContent>
        </Tooltip>
      )}
    </span>
  );
}

const fmtDue = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  timeZone: "America/New_York",
});
export const formatDue = (iso: string) => `${fmtDue.format(new Date(iso))} ET`;
