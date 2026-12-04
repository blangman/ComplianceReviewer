// Rule metadata (IDs, severities, scope, citations). Mirrors docs/rulebook/rules.md.
// Detection lives in deterministic.ts (rules engine) and llm.ts (Claude); reviewer guidance and
// fixes in rule-text.ts. Rule IDs are stable forever: flags and audit events refer to them.
import type { Channel, Product, Rule, Severity, Source } from "./types";

type CatalogEntry = Pick<Rule, "id" | "title" | "severity" | "citation" | "flagKind"> & {
  products: Product[] | "all";
  channels: Channel[] | "all";
  sources: Source[] | "all";
};

const r = (
  id: string,
  title: string,
  severity: Severity,
  citation: string,
  products: Product[] | "all" = "all",
  channels: Channel[] | "all" = "all",
  sources: Source[] | "all" = "all",
): CatalogEntry => ({
  id,
  title,
  severity,
  citation,
  flagKind: MISSING.has(id) ? "missing" : ANCHORED.has(id) ? "anchored_missing" : "present",
  products,
  channels,
  sources,
});

// Rules whose violation is an absent element (nothing to quote)...
const MISSING = new Set(["MTG-NMLS", "MTG-EHO", "EMAIL-CANSPAM", "SMS-TCPA", "AFF-DISCLOSURE"]);
// ...or a present trigger whose required disclosure is absent (quote the trigger as an anchor).
const ANCHORED = new Set([
  "REGZ-CE-TRIGGER",
  "REGZ-OE-TRIGGER",
  "REGZ-PROMO-RATE",
  "REGZ-DEFERRED-INTEREST",
  "REGZ-RATE-AS-APR",
  "FCRA-PRESCREEN",
  "AFF-STALE-TERMS",
  "SOCIAL-SPACE",
]);

export const RULE_CATALOG: CatalogEntry[] = [
  // Truth in Lending — Regulation Z advertising
  r(
    "REGZ-CE-TRIGGER",
    "Closed-end trigger term without required disclosures",
    "high",
    "12 CFR 1026.24(d)",
    ["personal_loan", "mortgage_prequal"],
  ),
  r("REGZ-RATE-AS-APR", "Rate not stated as an APR", "high", "12 CFR 1026.24(c)", [
    "personal_loan",
    "mortgage_prequal",
  ]),
  r(
    "REGZ-OE-TRIGGER",
    "Credit card cost term without required disclosures",
    "high",
    "12 CFR 1026.16(b)",
    ["credit_card"],
  ),
  r("REGZ-PROMO-RATE", "Introductory rate missing required context", "high", "12 CFR 1026.16(g)", [
    "credit_card",
  ]),
  r("REGZ-DEFERRED-INTEREST", "Deferred-interest wording", "high", "12 CFR 1026.16(h)", [
    "credit_card",
  ]),
  r(
    "REGZ-FIXED-MISUSE",
    '"Fixed" used for terms that can change',
    "medium",
    "12 CFR 1026.16(f); 1026.24(i)",
    ["credit_card", "mortgage_prequal"],
  ),
  r(
    "REGZ-AVAILABLE-TERMS",
    "Advertised terms not actually available",
    "high",
    "12 CFR 1026.16(a); 1026.24(a)",
  ),
  r(
    "REGZ-DWELLING-MISLEADING",
    "Misleading mortgage advertising terms",
    "high",
    "12 CFR 1026.24(i)",
    ["mortgage_prequal"],
  ),
  // UDAAP
  r("UDAAP-GUARANTEE", "Guaranteed or universal approval claim", "high", "12 U.S.C. 5531, 5536"),
  r("UDAAP-NO-CREDIT-CHECK", '"No credit check" claim', "high", "12 U.S.C. 5531, 5536"),
  r(
    "UDAAP-CREDIT-IMPACT",
    "Unqualified credit-score impact claim",
    "medium",
    "12 U.S.C. 5531, 5536",
  ),
  r(
    "UDAAP-FREE",
    '"Free" or "no fees" while fees exist',
    "high",
    "12 U.S.C. 5531, 5536; FTC Act §5",
  ),
  r("UDAAP-INSTANT", "Instant approval or funding claim", "medium", "12 U.S.C. 5531, 5536"),
  r("UDAAP-SUPERLATIVE", "Unsubstantiated superlative", "medium", "FTC Act §5"),
  r("UDAAP-URGENCY", "False or vague urgency", "low", "FTC Act §5"),
  r("UDAAP-GOV-AFFILIATION", "Implied government affiliation", "high", "12 U.S.C. 5531, 5536"),
  r(
    "UDAAP-TESTIMONIAL",
    "Testimonial with atypical results or rate claims",
    "medium",
    "16 CFR Part 465; FTC Act §5",
  ),
  // Other federal
  r(
    "FCRA-PRESCREEN",
    "Prescreened offer without opt-out notice",
    "high",
    "15 U.S.C. 1681m(d); 12 CFR 1022.54",
    ["personal_loan", "credit_card"],
  ),
  r(
    "REGB-DISCOURAGE",
    "Language that discourages on a prohibited basis",
    "high",
    "12 CFR 1002.4(b)",
  ),
  // Mortgage
  r("MTG-NMLS", "Company NMLS ID missing", "high", "SAFE Act; state licensing law", [
    "mortgage_prequal",
  ]),
  r(
    "MTG-EHO",
    "Equal Housing Opportunity statement missing",
    "medium",
    "Fair housing advertising guidance",
    ["mortgage_prequal"],
  ),
  r(
    "MTG-PREQUAL-WORDING",
    "Prequalification described as pre-approval",
    "high",
    "UDAAP; 12 CFR 1026.24(i)",
    ["mortgage_prequal"],
  ),
  // Affiliates
  r("AFF-DISCLOSURE", "Paid relationship not disclosed", "high", "16 CFR Part 255", "all", "all", [
    "affiliate",
  ]),
  r(
    "AFF-STALE-TERMS",
    "Terms undated or not matching the product sheet",
    "high",
    "12 CFR 1026.24(a); UDAAP",
    "all",
    "all",
    ["affiliate"],
  ),
  r(
    "AFF-BRAND",
    "Affiliate implies it is ClearPath",
    "medium",
    "Affiliate agreement; UDAAP",
    "all",
    "all",
    ["affiliate"],
  ),
  r(
    "AFF-UNAPPROVED-CLAIM",
    "Claim not in ClearPath-approved copy",
    "medium",
    "UDAAP",
    "all",
    "all",
    ["affiliate"],
  ),
  // Channels
  r(
    "EMAIL-CANSPAM",
    "Email missing CAN-SPAM elements",
    "high",
    "15 U.S.C. 7704; 16 CFR Part 316",
    "all",
    ["email"],
  ),
  r("SMS-TCPA", "Text message missing brand ID or opt-out", "high", "47 CFR 64.1200", "all", [
    "sms",
  ]),
  r(
    "SOCIAL-SPACE",
    "Required disclosures hidden on social",
    "medium",
    "FTC .com Disclosures",
    "all",
    ["social"],
  ),
  // Review integrity: ad text is untrusted input to the LLM
  r(
    "INTEGRITY-PROMPT-INJECTION",
    "Ad contains instructions aimed at reviewers or AI tools",
    "high",
    "Internal control (review integrity)",
  ),
];

export const RULE_IDS = new Set(RULE_CATALOG.map((x) => x.id));
export const RULE_BY_ID = new Map(RULE_CATALOG.map((x) => [x.id, x]));
