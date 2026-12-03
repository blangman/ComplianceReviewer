import assert from "node:assert/strict";
import { test } from "node:test";
import { assessRisk } from "./routing";

test("clean in-house personal loan display ad goes to the fast lane", () => {
  const r = assessRisk({
    flags: [],
    product: "personal_loan",
    channel: "display",
    source: "in_house",
    hasRateTerms: false,
  });
  assert.equal(r.score, 10);
  assert.equal(r.route, "fast_lane");
  assert.equal(r.forcedSenior, false);
});

test("any high-severity flag forces senior even with a low score", () => {
  const r = assessRisk({
    flags: [{ severity: "high" }],
    product: "personal_loan",
    channel: "display",
    source: "in_house",
    hasRateTerms: false,
  });
  assert.equal(r.route, "senior");
  assert.equal(r.forcedSenior, true);
});

test("dismissed flags don't count", () => {
  const r = assessRisk({
    flags: [{ severity: "high", disposition: "dismissed" }],
    product: "personal_loan",
    channel: "display",
    source: "in_house",
    hasRateTerms: false,
  });
  assert.equal(r.forcedSenior, false);
  assert.equal(r.route, "fast_lane");
});

test("thresholds: 60 is senior, 30 is standard", () => {
  // 15 (medium) + 10 (card) + 15 (affiliate) + 10 (rates) + 10 (email) = 60 → senior threshold
  const r = assessRisk({
    flags: [{ severity: "medium" }],
    product: "credit_card",
    channel: "email",
    source: "affiliate",
    hasRateTerms: true,
  });
  assert.equal(r.score, 60);
  assert.equal(r.route, "senior");
  const s = assessRisk({
    flags: [{ severity: "low" }],
    product: "credit_card",
    channel: "social",
    source: "in_house",
    hasRateTerms: true,
  });
  assert.equal(s.score, 30); // 5 + 10 + 10 + 5
  assert.equal(s.route, "standard");
});

test("content points cap at 60 and the total clamps to 100", () => {
  const r = assessRisk({
    flags: [
      { severity: "medium" },
      { severity: "medium" },
      { severity: "medium" },
      { severity: "medium" },
      { severity: "medium" },
    ],
    product: "mortgage_prequal",
    channel: "email",
    source: "affiliate",
    hasRateTerms: true,
    submitter: { submissions: 4, firstPassRate: 0.25 },
    recentIssueForProductChannel: true,
  });
  assert.equal(r.breakdown.find((f) => f.factor === "content_flags")?.points, 60);
  assert.equal(r.score, 100);
});

test("a reliable submitter earns a discount", () => {
  const r = assessRisk({
    flags: [],
    product: "credit_card",
    channel: "email",
    source: "in_house",
    hasRateTerms: true,
    submitter: { submissions: 12, firstPassRate: 0.95 },
  });
  assert.equal(r.score, 20); // 10 + 10 + 10 - 10
  assert.equal(r.route, "fast_lane");
});

test("AI unavailable: a clean low-score ad is held at standard, never fast lane", () => {
  const r = assessRisk({
    flags: [],
    product: "personal_loan",
    channel: "display",
    source: "in_house",
    hasRateTerms: false,
    llmStatus: "unavailable",
  });
  assert.equal(r.score, 10);
  assert.equal(r.route, "standard");
  assert.equal(r.llmFloor, true);
});

test("track-record discount never applies to a flagged ad", () => {
  const r = assessRisk({
    flags: [{ severity: "low" }],
    product: "credit_card",
    channel: "email",
    source: "in_house",
    hasRateTerms: true,
    submitter: { submissions: 50, firstPassRate: 0.99 },
  });
  assert.equal(
    r.breakdown.some((f) => f.factor === "submitter_history"),
    false,
  );
  assert.equal(r.score, 35); // 5 + 10 + 10 + 10, no discount
  assert.equal(r.route, "standard");
});
