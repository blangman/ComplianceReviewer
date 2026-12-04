import "server-only";
import type { MetricRow } from "@/lib/metrics/summary";
import { db, must } from "./client";

/** Every ad's throughput figures from v_submission_metrics (simulated and live, labeled). */
export async function getMetricRows(): Promise<MetricRow[]> {
  return must(
    await db()
      .from("v_submission_metrics")
      .select(
        "route, is_simulated, submitted_at, first_review_at, decided_at, rounds, reviewer_minutes, queue_wait_hours, cycle_hours, first_pass, on_time",
      ),
  ) as MetricRow[];
}

export interface QaTally {
  simulated: boolean;
  open: number;
  confirmed: number;
  defects: number;
}

/** Senior QA of sampled fast-lane approvals: completed outcomes give the escape rate. */
export async function getQaTallies(): Promise<QaTally[]> {
  const rows = must(
    await db().from("qa_samples").select("outcome, submissions(is_simulated)"),
  ) as unknown as { outcome: string | null; submissions: { is_simulated: boolean } | null }[];
  return [true, false].map((simulated) => {
    const mine = rows.filter((r) => (r.submissions?.is_simulated ?? false) === simulated);
    return {
      simulated,
      open: mine.filter((r) => r.outcome === "pending").length,
      confirmed: mine.filter((r) => r.outcome === "confirmed").length,
      defects: mine.filter((r) => r.outcome === "defect").length,
    };
  });
}
