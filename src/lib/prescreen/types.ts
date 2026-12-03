// Shared domain types. The rules engine, the LLM parser, the UI, the database layer
// and the eval harness all import from here. Keep in sync with
// .claude/skills/compliance-rules/reference/schemas.md and supabase/migrations.

export const PRODUCTS = ["personal_loan", "credit_card", "mortgage_prequal"] as const;
export const CHANNELS = [
  "email",
  "sms",
  "social",
  "display",
  "landing_page",
  "direct_mail",
  "affiliate_page",
] as const;
export const SOURCES = ["in_house", "affiliate"] as const;
export const SEVERITIES = ["high", "medium", "low"] as const;

export type Product = (typeof PRODUCTS)[number];
export type Channel = (typeof CHANNELS)[number];
export type Source = (typeof SOURCES)[number];
export type Severity = (typeof SEVERITIES)[number];
export type Layer = "det" | "llm" | "human";
export type Route = "fast_lane" | "standard" | "senior";
export type FlagDisposition = "open" | "accepted" | "dismissed";
/** present: the problem is words in the ad (verbatim quote required).
 *  missing: a required element is absent (nothing to quote; optional anchor quote). */
export type FlagKind = "present" | "missing";
/** How a rule's violations show up: words present, an element missing, or a trigger
 *  present whose required disclosure is missing (anchored on the trigger text). */
export type RuleFlagKind = "present" | "missing" | "anchored_missing";
export type FlagVerification = "verbatim" | "absence_confirmed" | "unverified";
export type LlmStatus = "ok" | "unavailable" | "skipped";

export interface Rule {
  id: string; // e.g. "REGZ-CE-TRIGGER" — stable forever
  title: string;
  severity: Severity;
  flagKind: RuleFlagKind;
  products: Product[] | "all";
  channels: Channel[] | "all";
  sources: Source[] | "all";
  citation: string;
  guidance: string; // shown to reviewers and fed to the LLM
  fixTemplate?: string;
  patterns?: string[]; // regex sources for the deterministic layer (case-insensitive)
  requires?: string[]; // regex sources that must ALSO appear when a pattern hits (missing => flag)
  enabled: boolean;
}

export type Flag = FlagBase &
  (
    | { kind: "present"; quote: string } // verbatim span; dropped if not found in the ad
    | { kind: "missing"; missingElement: string; quote?: string } // quote = optional anchor (e.g. the trigger term)
  );

interface FlagBase {
  ruleId: string;
  severity: Severity;
  verification?: FlagVerification; // present → verbatim; missing → absence_confirmed if a detector re-checked it
  start?: number;
  end?: number;
  explanation: string;
  suggestedFix?: string;
  layer: Layer;
  confidence?: number; // 0..1, llm only
  disposition?: FlagDisposition;
}

export interface RiskFactor {
  factor:
    | "content_flags"
    | "product"
    | "source"
    | "rate_terms"
    | "channel"
    | "submitter_history"
    | "recent_issues";
  label: string; // human-readable, e.g. "Affiliate source"
  points: number;
}

export interface RiskAssessment {
  score: number; // 0..100
  route: Route;
  breakdown: RiskFactor[];
  forcedSenior: boolean; // true when any high-severity flag forced the senior queue
  llmFloor: boolean; // true when the fast lane was blocked because the AI layer didn't run
}

export interface PrescreenResult {
  flags: Flag[];
  risk: RiskAssessment;
  model?: string;
  latencyMs: number;
}

export interface Fixture {
  id: string; // "pl-email-002"
  title?: string;
  product: Product;
  channel: Channel;
  source: Source;
  partner?: string;
  content: string;
  expected: { ruleId: string; quoteHint?: string }[]; // [] = clean ad
  notes?: string;
}
