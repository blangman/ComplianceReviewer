// Risk-factor routing, modeled on the factors in FINRA Regulatory Notice 26-14
// (product complexity, preparer history, affiliate/third-party, rates or comparisons,
// medium/distribution, history of issues), adapted for a consumer lender.
// Pure and deterministic: the same inputs always give the same score and breakdown.
import type {
  Channel,
  Flag,
  LlmStatus,
  Product,
  RiskAssessment,
  RiskFactor,
  Route,
  Source,
} from "./types";

export const SEVERITY_POINTS = { high: 40, medium: 15, low: 5 } as const;
export const CONTENT_POINTS_CAP = 60;
export const PRODUCT_POINTS: Record<Product, number> = {
  mortgage_prequal: 15,
  credit_card: 10,
  personal_loan: 5,
};
export const CHANNEL_POINTS: Record<Channel, number> = {
  direct_mail: 10,
  email: 10,
  sms: 10,
  landing_page: 5,
  affiliate_page: 5,
  social: 5,
  display: 5,
};
export const AFFILIATE_POINTS = 15;
export const RATE_TERMS_POINTS = 10;
export const RECENT_ISSUE_POINTS = 5;
export const THRESHOLDS = { senior: 60, standard: 25 } as const;
// Track-record bonus/penalty. The discount is capped and only applies to ads with no live
// flags, so a good record can never pull a flagged ad into the fast lane. Fast-lane approvals
// are also randomly QA-sampled, and a QA defect counts against the record (see submitter_stats).
export const SUBMITTER_PENALTY = 10;
export const SUBMITTER_DISCOUNT_MAX = 10;

export interface SubmitterStats {
  submissions: number; // decided submissions so far
  firstPassRate: number; // 0..1, approved without "request changes"
}

export interface RiskInput {
  flags: Pick<Flag, "severity" | "disposition">[];
  product: Product;
  channel: Channel;
  source: Source;
  hasRateTerms: boolean; // any APR, rate, payment, fee or term amount detected
  submitter?: SubmitterStats;
  recentIssueForProductChannel?: boolean; // top violation for this product+channel in the last 30 days
  llmStatus?: LlmStatus; // anything but "ok" means only the rules engine looked: never fast lane
}

const PRODUCT_LABEL: Record<Product, string> = {
  mortgage_prequal: "Mortgage product",
  credit_card: "Credit card product",
  personal_loan: "Personal loan product",
};

export function assessRisk(input: RiskInput): RiskAssessment {
  const live = input.flags.filter((f) => f.disposition !== "dismissed");
  const breakdown: RiskFactor[] = [];

  const raw = live.reduce((sum, f) => sum + SEVERITY_POINTS[f.severity], 0);
  if (raw > 0) {
    const counts = (["high", "medium", "low"] as const)
      .map((s) => [s, live.filter((f) => f.severity === s).length] as const)
      .filter(([, n]) => n > 0)
      .map(([s, n]) => `${n} ${s}`)
      .join(", ");
    breakdown.push({
      factor: "content_flags",
      label: `Flags: ${counts}${raw > CONTENT_POINTS_CAP ? " (capped)" : ""}`,
      points: Math.min(raw, CONTENT_POINTS_CAP),
    });
  }

  breakdown.push({
    factor: "product",
    label: PRODUCT_LABEL[input.product],
    points: PRODUCT_POINTS[input.product],
  });
  if (input.source === "affiliate") {
    breakdown.push({ factor: "source", label: "Affiliate source", points: AFFILIATE_POINTS });
  }
  if (input.hasRateTerms) {
    breakdown.push({
      factor: "rate_terms",
      label: "States rates, payments or fees",
      points: RATE_TERMS_POINTS,
    });
  }
  breakdown.push({
    factor: "channel",
    label: `Channel: ${input.channel.replace("_", " ")}`,
    points: CHANNEL_POINTS[input.channel],
  });

  const s = input.submitter;
  if (s && s.submissions > 0 && s.firstPassRate < 0.5) {
    breakdown.push({
      factor: "submitter_history",
      label: `Submitter first-pass rate ${Math.round(s.firstPassRate * 100)}%`,
      points: SUBMITTER_PENALTY,
    });
  } else if (s && s.submissions >= 10 && s.firstPassRate > 0.9 && live.length === 0) {
    breakdown.push({
      factor: "submitter_history",
      label: `Submitter first-pass rate ${Math.round(s.firstPassRate * 100)}% (capped discount)`,
      points: -SUBMITTER_DISCOUNT_MAX,
    });
  }
  if (input.recentIssueForProductChannel) {
    breakdown.push({
      factor: "recent_issues",
      label: "Recent issues for this product and channel",
      points: RECENT_ISSUE_POINTS,
    });
  }

  const score = Math.max(
    0,
    Math.min(
      100,
      breakdown.reduce((sum, f) => sum + f.points, 0),
    ),
  );
  const forcedSenior = live.some((f) => f.severity === "high");
  let route: Route = forcedSenior
    ? "senior"
    : score >= THRESHOLDS.senior
      ? "senior"
      : score >= THRESHOLDS.standard
        ? "standard"
        : "fast_lane";
  // Floor: if Claude didn't run, a serious issue could be unflagged, so no fast lane.
  // The database enforces the same floors in record_prescreen().
  const llmFloor = route === "fast_lane" && (input.llmStatus ?? "ok") !== "ok";
  if (llmFloor) route = "standard";

  return { score, route, breakdown, forcedSenior, llmFloor };
}
