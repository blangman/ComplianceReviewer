import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getMetricRows, getQaTallies } from "@/lib/db/metrics";
import {
  EXCEL_EMAIL_BASELINE,
  type BaselineMetric,
  type ThroughputKey,
} from "@/lib/metrics/baseline";
import {
  byRoute,
  formatHours,
  formatRate,
  summarize,
  weeklyCycle,
  type Summary,
} from "@/lib/metrics/summary";
import { ROUTE_LABEL } from "@/lib/labels";
import { currentUser } from "@/lib/session";
import { TrendChart } from "./trend-chart";

export const metadata = { title: "Throughput · ClearPath Review" };

const LIVE_MIN_DECIDED = 20; // below this, live numbers are shown but not compared

export default function MetricsPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Throughput</h1>
        <p className="text-muted-foreground text-sm leading-6">
          How fast ads get a decision, and how much reviewer time each one takes, compared with the
          Excel-and-email process.{" "}
          <strong className="text-foreground">
            None of these numbers are measured at a real company:
          </strong>{" "}
          the baseline is an industry survey plus stated assumptions, and the new workflow is 8
          weeks of simulated operation. Live demo activity is shown separately and never mixed in.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[900px] w-full rounded-xl" />}>
        <Metrics />
      </Suspense>
    </div>
  );
}

type Row = { key: ThroughputKey; lowerIsBetter: boolean; pick: (s: Summary) => number | null };
const ROWS: Row[] = [
  { key: "cycle_hours", lowerIsBetter: true, pick: (s) => s.cycleHoursAvg },
  { key: "queue_wait_hours", lowerIsBetter: true, pick: (s) => s.queueWaitHoursAvg },
  { key: "rounds", lowerIsBetter: true, pick: (s) => s.rounds },
  { key: "reviewer_minutes", lowerIsBetter: true, pick: (s) => s.reviewerMinutes },
  { key: "first_pass_rate", lowerIsBetter: false, pick: (s) => s.firstPassRate },
  { key: "on_time_rate", lowerIsBetter: false, pick: (s) => s.onTimeRate },
  { key: "ads_per_reviewer_week", lowerIsBetter: false, pick: (s) => s.adsPerReviewerWeek },
];
const baseline = (k: ThroughputKey) => EXCEL_EMAIL_BASELINE.find((b) => b.key === k)!;

function fmt(unit: BaselineMetric["unit"], v: number | null): string {
  if (v === null) return "—";
  switch (unit) {
    case "hours":
      return formatHours(v);
    case "rounds":
      return v.toFixed(1);
    case "minutes":
      return `${v.toFixed(1)} min`;
    case "ratio":
      return formatRate(v);
    case "ads":
      return `${Math.round(v)}`;
  }
}

const SOURCE_TAG: Record<BaselineMetric["source"], string> = {
  industry_survey: "Industry survey",
  assumption: "Assumption",
};

async function Metrics() {
  await currentUser();
  const [rows, qa] = await Promise.all([getMetricRows(), getQaTallies()]);
  const simRows = rows.filter((r) => r.is_simulated);
  const liveRows = rows.filter((r) => !r.is_simulated);
  const sim = summarize(simRows);
  const live = summarize(liveRows);
  const routes = byRoute(simRows);
  const trend = weeklyCycle(simRows);
  const simQa = qa.find((q) => q.simulated)!;
  const liveQa = qa.find((q) => !q.simulated)!;
  const liveComparable = live.decided >= LIVE_MIN_DECIDED;

  return (
    <div className="flex flex-col gap-10">
      {/* Headline tiles: simulated vs baseline */}
      <section className="flex flex-col gap-3">
        <SectionHead
          title="New workflow vs Excel and email"
          tag="Simulated · 8 weeks"
          note={`${sim.decided} simulated ads, every one decided. Each tile compares with the baseline below it.`}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ROWS.map((r) => {
            const b = baseline(r.key);
            const v = r.pick(sim);
            const change = v === null ? null : (v - b.value) / b.value;
            const better = change !== null && (r.lowerIsBetter ? change < 0 : change > 0);
            return (
              <div key={r.key} className="bg-background flex flex-col gap-1 rounded-xl border p-4">
                <span className="text-muted-foreground text-xs">{b.label}</span>
                <span className="text-2xl font-semibold tracking-tight">{fmt(b.unit, v)}</span>
                {r.key === "cycle_hours" && sim.cycleHoursMedian !== null && (
                  <span className="text-muted-foreground text-xs">
                    median {formatHours(sim.cycleHoursMedian)}
                  </span>
                )}
                <span className="mt-auto pt-2 text-xs">
                  {change !== null && (
                    <span
                      className={
                        better ? "font-medium text-emerald-700" : "font-medium text-red-700"
                      }
                    >
                      {change < 0 ? "↓" : "↑"} {Math.abs(Math.round(change * 100))}%{" "}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    vs {fmt(b.unit, b.value)} ({SOURCE_TAG[b.source].toLowerCase()})
                  </span>
                </span>
              </div>
            );
          })}
          <div className="text-muted-foreground flex items-center rounded-xl border border-dashed p-4 text-xs leading-5">
            Ads per reviewer-week = 25 focused review hours ÷ reviewer minutes per ad.
          </div>
        </div>
      </section>

      {/* Trend */}
      <section className="flex flex-col gap-3">
        <SectionHead
          title="Median time to decision, by week submitted"
          tag="Simulated"
          note="Each point is the ads submitted that week; the gray line is the Excel-and-email baseline. The simulation has no trend built in, so week-to-week movement is noise from about 20 ads a week. With real use, this is where improvement (or drift) would show."
        />
        <div className="bg-background rounded-xl border p-5">
          <TrendChart
            points={trend}
            baselineHours={baseline("cycle_hours").value}
            baselineLabel="Excel and email"
          />
        </div>
      </section>

      {/* Full comparison table */}
      <section className="flex flex-col gap-3">
        <SectionHead
          title="Before and after, with sources"
          note="Three separate series. Live demo numbers come from people using this deployment."
        />
        <div className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground border-b text-xs">
              <tr>
                <th className="px-4 py-2.5 font-normal">Metric</th>
                <th className="px-4 py-2.5 font-normal">Excel and email (baseline)</th>
                <th className="px-4 py-2.5 font-normal">ClearPath Review (simulated)</th>
                <th className="px-4 py-2.5 font-normal">
                  Live demo ({live.decided} decided of {live.ads})
                </th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => {
                const b = baseline(r.key);
                return (
                  <tr key={r.key} className="border-b align-top last:border-b-0">
                    <td className="px-4 py-2.5">{b.label}</td>
                    <td className="px-4 py-2.5">
                      {fmt(b.unit, b.value)}{" "}
                      <span className="text-muted-foreground text-xs" title={b.note}>
                        · {SOURCE_TAG[b.source]}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">{fmt(b.unit, r.pick(sim))}</td>
                    <td className={`px-4 py-2.5 ${liveComparable ? "" : "text-muted-foreground"}`}>
                      {fmt(b.unit, r.pick(live))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <details className="text-muted-foreground text-xs">
          <summary className="cursor-pointer">Where the baseline figures come from</summary>
          <ul className="mt-2 flex max-w-3xl list-disc flex-col gap-1 pl-5">
            {EXCEL_EMAIL_BASELINE.map((b) => (
              <li key={b.key}>
                <span className="text-foreground">{b.label}</span> ({SOURCE_TAG[b.source]}):{" "}
                {b.note}
              </li>
            ))}
          </ul>
        </details>
        {!liveComparable && (
          <p className="text-muted-foreground text-xs">
            Live demo: only {live.decided} decided ads so far, too few to compare (shown in gray
            until there are {LIVE_MIN_DECIDED}). Demo reviews take seconds, so reviewer time and capacity
            aren&apos;t meaningful yet, and live ads aren&apos;t routed to queues until the pre-screen
            is built.
          </p>
        )}
      </section>

      {/* By queue */}
      <section className="flex flex-col gap-3">
        <SectionHead
          title="By queue"
          tag="Simulated"
          note="Risk-based routing: light ads get a light review, senior reviewers spend their time where the risk is."
        />
        <div className="bg-background overflow-x-auto rounded-xl border">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground border-b text-xs">
              <tr>
                <th className="px-4 py-2.5 font-normal">Queue</th>
                <th className="px-4 py-2.5 font-normal">Share of ads</th>
                <th className="px-4 py-2.5 font-normal">Time to decision (median)</th>
                <th className="px-4 py-2.5 font-normal">Reviewer minutes per ad</th>
                <th className="px-4 py-2.5 font-normal">Approved on first pass</th>
              </tr>
            </thead>
            <tbody>
              {routes.map(({ route, share, summary }) => (
                <tr key={route} className="border-b last:border-b-0">
                  <td className="px-4 py-2.5 font-medium">{ROUTE_LABEL[route]}</td>
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="w-10 tabular-nums">{formatRate(share)}</span>
                      <span className="viz-root bg-muted hidden h-2 w-32 overflow-hidden rounded-full sm:block">
                        <span
                          className="block h-full rounded-full bg-[var(--series-1)]"
                          style={{ width: `${share * 100}%` }}
                        />
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">
                    {formatHours(summary.cycleHoursMedian)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">
                    {fmt("minutes", summary.reviewerMinutes)}
                  </td>
                  <td className="px-4 py-2.5 tabular-nums">{formatRate(summary.firstPassRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* QA */}
      <section className="flex flex-col gap-3">
        <SectionHead
          title="Fast-lane quality checks"
          note="10% of fast-lane approvals are picked at random for a second look by a senior reviewer who wasn't the approver. Defects found are the escape rate."
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <Tile
            label="Escape rate (simulated)"
            value={
              simQa.confirmed + simQa.defects
                ? formatRate(simQa.defects / (simQa.confirmed + simQa.defects))
                : "—"
            }
            sub={`${simQa.defects} defects in ${simQa.confirmed + simQa.defects} completed checks`}
          />
          <Tile
            label="Completed checks (live demo)"
            value={`${liveQa.confirmed + liveQa.defects}`}
            sub={`${liveQa.defects} defects found`}
          />
          <Tile
            label="Waiting for a senior check (live demo)"
            value={`${liveQa.open}`}
            sub="Sampled when a fast-lane ad is approved"
          />
        </div>
      </section>

      <p className="text-muted-foreground max-w-3xl text-xs leading-5">
        Definitions: time to decision runs from first submission to the final decision across all
        rounds; time in queue runs from submission until a reviewer opens the ad; reviewer minutes
        add up review sessions, each capped at 45 minutes. A QA-found defect counts as a first-pass
        failure. Per-ad figures count decided ads only.
      </p>
    </div>
  );
}

function SectionHead({ title, tag, note }: { title: string; tag?: string; note?: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 className="flex items-center gap-2 text-base font-medium">
        {title}
        {tag && (
          <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono text-[11px] font-normal text-amber-900 uppercase">
            {tag}
          </span>
        )}
      </h2>
      {note && <p className="text-muted-foreground text-sm">{note}</p>}
    </div>
  );
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="bg-background flex flex-col gap-1 rounded-xl border p-4">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="text-2xl font-semibold tracking-tight">{value}</span>
      <span className="text-muted-foreground text-xs">{sub}</span>
    </div>
  );
}
