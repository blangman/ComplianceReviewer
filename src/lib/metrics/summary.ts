// Throughput summaries from v_submission_metrics rows (definitions: docs/DESIGN.md section 1).
// Pure, so the metrics page and its tests compute the same thing.
import { FOCUSED_REVIEW_HOURS_PER_WEEK } from "./baseline";

export type RouteKey = "fast_lane" | "standard" | "senior";

export interface MetricRow {
  route: RouteKey | null;
  is_simulated: boolean;
  submitted_at: string;
  first_review_at: string | null;
  decided_at: string | null;
  rounds: number;
  reviewer_minutes: number | string | null;
  queue_wait_hours: number | string | null;
  cycle_hours: number | string | null;
  first_pass: boolean | null;
  on_time: boolean | null;
}

export interface Summary {
  ads: number;
  decided: number;
  cycleHoursAvg: number | null;
  cycleHoursMedian: number | null;
  queueWaitHoursAvg: number | null;
  rounds: number | null;
  reviewerMinutes: number | null;
  firstPassRate: number | null;
  onTimeRate: number | null;
  adsPerReviewerWeek: number | null;
}

const num = (v: number | string | null | undefined) =>
  v === null || v === undefined || v === "" ? null : Number(v);

export function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

const share = (rows: MetricRow[], pick: (r: MetricRow) => boolean | null) => {
  const known = rows.filter((r) => pick(r) !== null);
  return known.length ? known.filter((r) => pick(r)).length / known.length : null;
};

/**
 * Per-ad figures (time to decision, rounds, reviewer minutes, first pass, on time) count
 * decided ads only, so ads still in review don't drag the averages down. Time in queue counts
 * every ad a reviewer has opened.
 */
export function summarize(rows: MetricRow[]): Summary {
  const decided = rows.filter((r) => r.decided_at);
  const cycles = decided.map((r) => num(r.cycle_hours)).filter((v): v is number => v !== null);
  const waits = rows
    .filter((r) => r.first_review_at)
    .map((r) => num(r.queue_wait_hours))
    .filter((v): v is number => v !== null);
  const minutes = mean(decided.map((r) => num(r.reviewer_minutes) ?? 0));
  return {
    ads: rows.length,
    decided: decided.length,
    cycleHoursAvg: mean(cycles),
    cycleHoursMedian: median(cycles),
    queueWaitHoursAvg: mean(waits),
    rounds: mean(decided.map((r) => r.rounds)),
    reviewerMinutes: minutes,
    firstPassRate: share(decided, (r) => r.first_pass),
    onTimeRate: share(decided, (r) => r.on_time),
    // Under a minute per ad isn't a real review (demo clicks); capacity would be meaningless.
    adsPerReviewerWeek:
      minutes !== null && minutes >= 1 ? (FOCUSED_REVIEW_HOURS_PER_WEEK * 60) / minutes : null,
  };
}

export function byRoute(rows: MetricRow[]): { route: RouteKey; share: number; summary: Summary }[] {
  const routed = rows.filter((r) => r.route);
  return (["fast_lane", "standard", "senior"] as const).map((route) => {
    const these = routed.filter((r) => r.route === route);
    return {
      route,
      share: routed.length ? these.length / routed.length : 0,
      summary: summarize(these),
    };
  });
}

/** Monday 00:00 UTC of the week containing the date. */
export function weekStart(iso: string): string {
  const d = new Date(iso);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  d.setUTCDate(d.getUTCDate() - day);
  d.setUTCHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

/**
 * Median time to decision by the week ads were submitted, oldest first. Grouping by submission
 * week (not decision week) keeps each week's group complete: the last decision weeks of a
 * period only hold the slow tail. Weeks with fewer than minAds decided ads are left out.
 */
export function weeklyCycle(
  rows: MetricRow[],
  minAds = 5,
): { week: string; decided: number; medianHours: number }[] {
  const groups = new Map<string, number[]>();
  for (const r of rows) {
    const h = num(r.cycle_hours);
    if (!r.decided_at || h === null) continue;
    const w = weekStart(r.submitted_at);
    groups.set(w, [...(groups.get(w) ?? []), h]);
  }
  return [...groups.entries()]
    .filter(([, hs]) => hs.length >= minAds)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, hs]) => ({ week, decided: hs.length, medianHours: median(hs)! }));
}

/** "19 h" under a day, "1.5 days" from a day up. */
export function formatHours(h: number | null): string {
  if (h === null) return "—";
  if (h < 23.5) return `${h < 10 ? h.toFixed(1) : Math.round(h)} h`;
  const d = h / 24;
  return `${d.toFixed(1)} ${d === 1 ? "day" : "days"}`;
}

export const formatRate = (r: number | null) => (r === null ? "—" : `${Math.round(r * 100)}%`);
