// Review due dates. Pure: pass `now` in so it is testable and cache-safe.
// Rule: due 2 business days before the launch date; with no launch date, 3 business days
// after submission. Business days skip Saturday and Sunday (no holiday calendar in the demo).
// Due time is 17:00 America/New_York, approximated as 22:00 UTC.

const DUE_HOUR_UTC = 22;

function isWeekend(d: Date) {
  const day = d.getUTCDay();
  return day === 0 || day === 6;
}

export function addBusinessDays(from: Date, n: number): Date {
  const d = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const step = n >= 0 ? 1 : -1;
  let left = Math.abs(n);
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + step);
    if (!isWeekend(d)) left--;
  }
  return d;
}

/** launchDate is "YYYY-MM-DD" or null. Never returns a time before `now`. */
export function computeDueAt(launchDate: string | null | undefined, now: Date): Date {
  let due: Date;
  if (launchDate) {
    const [y, m, d] = launchDate.split("-").map(Number);
    due = addBusinessDays(new Date(Date.UTC(y, m - 1, d)), -2);
  } else {
    due = addBusinessDays(now, 3);
  }
  due.setUTCHours(DUE_HOUR_UTC, 0, 0, 0);
  return due < now ? new Date(now.getTime()) : due;
}

export type DueState = "overdue" | "due_soon" | "ok";

/** Due within one day counts as due soon. */
export function dueState(dueAt: Date, now: Date): DueState {
  const ms = dueAt.getTime() - now.getTime();
  if (ms < 0) return "overdue";
  if (ms < 24 * 3600 * 1000) return "due_soon";
  return "ok";
}
