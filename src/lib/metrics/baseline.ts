// The "before" in the before/after throughput story: ClearPath's Excel-and-email process.
// Each figure says where it comes from. Survey-based figures are industry-wide, not ClearPath's;
// the rest are stated assumptions a compliance lead would replace with their own numbers
// (an editable "your baseline" form is a natural next step). Never present these as measured.

export type BaselineSource = "industry_survey" | "assumption";

export interface BaselineMetric {
  key: ThroughputKey;
  label: string;
  value: number;
  unit: "hours" | "rounds" | "minutes" | "ratio" | "ads";
  source: BaselineSource;
  note: string;
}

export type ThroughputKey =
  | "cycle_hours"
  | "queue_wait_hours"
  | "rounds"
  | "reviewer_minutes"
  | "first_pass_rate"
  | "on_time_rate"
  | "ads_per_reviewer_week";

/** Focused review hours per reviewer per week, used to turn minutes-per-ad into capacity. */
export const FOCUSED_REVIEW_HOURS_PER_WEEK = 25;

export const EXCEL_EMAIL_BASELINE: BaselineMetric[] = [
  {
    key: "cycle_hours",
    label: "Submission to decision",
    value: 108,
    unit: "hours",
    source: "industry_survey",
    note: "Over half of firms report 4–5 days to clear one piece of content (Saifr survey, 2026); 4.5 days used.",
  },
  {
    key: "queue_wait_hours",
    label: "Waiting before first review",
    value: 40,
    unit: "hours",
    source: "assumption",
    note: "Requests sit in a shared inbox with no due dates or priority; roughly the first two business days.",
  },
  {
    key: "rounds",
    label: "Review rounds per ad",
    value: 2.4,
    unit: "rounds",
    source: "assumption",
    note: "Feedback by email, re-sent attachments, missing details chased before review can start.",
  },
  {
    key: "reviewer_minutes",
    label: "Reviewer minutes per ad (all rounds)",
    value: 38,
    unit: "minutes",
    source: "assumption",
    note: "Reading every line by hand, checking disclosures against a spreadsheet, re-reading whole ads on resubmission.",
  },
  {
    key: "first_pass_rate",
    label: "Approved on first pass",
    value: 0.35,
    unit: "ratio",
    source: "assumption",
    note: "Marketers can't check their own work before submitting.",
  },
  {
    key: "on_time_rate",
    label: "Decided before launch deadline",
    value: 0.7,
    unit: "ratio",
    source: "assumption",
    note: "Launch dates live in email threads, so nobody sorts by them.",
  },
  {
    key: "ads_per_reviewer_week",
    label: "Ads a reviewer can clear per week",
    value: Math.round((FOCUSED_REVIEW_HOURS_PER_WEEK * 60) / 38),
    unit: "ads",
    source: "assumption",
    note: "Derived: 25 focused hours ÷ 38 minutes per ad.",
  },
];
