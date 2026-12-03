// Launch-date awareness: is this ad going to miss its launch, and what should a reviewer
// pick up next? Pure functions; the database computes due_at with compute_due_at()
// (17:00 ET on the business day before launch, or +3 business days with no launch date).
import type { Route } from "../prescreen/types";

/** Expected hours still needed to reach a decision, by queue. Assumptions to start with;
 *  replace with measured medians from v_submission_metrics once there is history. */
export const EXPECTED_REVIEW_HOURS: Record<Route, number> = {
  fast_lane: 4,
  standard: 12,
  senior: 24,
};
/** Expected time for a marketer to turn around requested changes. */
export const EXPECTED_RESUBMIT_HOURS = 8;

export type SubmissionStatus =
  "submitted" | "in_review" | "changes_requested" | "approved" | "rejected";
export type LaunchStatus = "on_track" | "at_risk" | "overdue" | "done";

export interface LaunchRiskInput {
  dueAt: Date;
  now: Date;
  route: Route | null; // null = not routed yet (pre-screen pending) → treated as standard
  status: SubmissionStatus;
}

export interface LaunchRisk {
  status: LaunchStatus;
  hoursToDue: number;
  expectedHoursNeeded: number;
  label: string;
}

export function assessLaunchRisk({ dueAt, now, route, status }: LaunchRiskInput): LaunchRisk {
  const hoursToDue = (dueAt.getTime() - now.getTime()) / 36e5;
  if (status === "approved" || status === "rejected") {
    return { status: "done", hoursToDue, expectedHoursNeeded: 0, label: "Decided" };
  }
  const review = EXPECTED_REVIEW_HOURS[route ?? "standard"];
  const expectedHoursNeeded =
    status === "changes_requested" ? EXPECTED_RESUBMIT_HOURS + review : review;

  if (hoursToDue < 0) {
    return {
      status: "overdue",
      hoursToDue,
      expectedHoursNeeded,
      label: `Overdue by ${fmt(-hoursToDue)}`,
    };
  }
  if (expectedHoursNeeded > hoursToDue) {
    return {
      status: "at_risk",
      hoursToDue,
      expectedHoursNeeded,
      label: `At risk: due in ${fmt(hoursToDue)}, typically needs ${fmt(expectedHoursNeeded)}`,
    };
  }
  return {
    status: "on_track",
    hoursToDue,
    expectedHoursNeeded,
    label: `Due in ${fmt(hoursToDue)}`,
  };
}

const STATUS_ORDER: Record<LaunchStatus, number> = { overdue: 0, at_risk: 1, on_track: 2, done: 3 };

export interface QueueItem {
  dueAt: Date;
  riskScore: number | null;
  launch: LaunchRisk;
}

/** Queue order: overdue, then at risk, then earliest due date, then highest risk score. */
export function compareQueueItems(a: QueueItem, b: QueueItem): number {
  return (
    STATUS_ORDER[a.launch.status] - STATUS_ORDER[b.launch.status] ||
    a.dueAt.getTime() - b.dueAt.getTime() ||
    (b.riskScore ?? 0) - (a.riskScore ?? 0)
  );
}

function fmt(hours: number): string {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))} min`;
  if (hours < 48) return `${Math.round(hours)} h`;
  return `${Math.round(hours / 24)} days`;
}
