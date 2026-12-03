import type { Channel, Product, Route, Source } from "./prescreen/types";

export type SubmissionStatus =
  "submitted" | "in_review" | "changes_requested" | "approved" | "rejected";
export const STATUSES: SubmissionStatus[] = [
  "submitted",
  "in_review",
  "changes_requested",
  "approved",
  "rejected",
];
export type DecisionKind = "approve" | "approve_with_changes" | "request_changes" | "reject";

export const PRODUCT_LABEL: Record<Product, string> = {
  personal_loan: "Personal loan",
  credit_card: "Credit card",
  mortgage_prequal: "Mortgage prequal",
};
export const CHANNEL_LABEL: Record<Channel, string> = {
  email: "Email",
  sms: "SMS",
  social: "Social",
  display: "Display",
  landing_page: "Landing page",
  direct_mail: "Direct mail",
  affiliate_page: "Affiliate page",
};
export const SOURCE_LABEL: Record<Source, string> = {
  in_house: "In-house",
  affiliate: "Affiliate",
};
export const STATUS_LABEL: Record<SubmissionStatus, string> = {
  submitted: "Submitted",
  in_review: "In review",
  changes_requested: "Changes requested",
  approved: "Approved",
  rejected: "Rejected",
};
export const ROUTE_LABEL: Record<Route, string> = {
  fast_lane: "Fast lane",
  standard: "Standard",
  senior: "Senior",
};
export const DECISION_LABEL: Record<DecisionKind, string> = {
  approve: "Approved",
  approve_with_changes: "Approved with changes",
  request_changes: "Requested changes",
  reject: "Rejected",
};

/** Audit actions -> sentence fragments for the activity log. */
export const AUDIT_LABEL: Record<string, string> = {
  submitted: "submitted version 1",
  resubmitted: "resubmitted",
  assigned: "took the review",
  review_started: "started reviewing",
  commented: "commented",
  decided: "decided",
  approved: "approved",
};
