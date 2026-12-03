---
name: eval-prescreen
description: Build, run and interpret the pre-screen eval (precision, recall and critical misses against labeled fixture ads). Use after changing pre-screen rules, the LLM prompt, the model or fixtures; when asked how accurate the pre-screen is; or to add fixtures and update the baseline.
argument-hint: "[--fast] [rule-id]"
---

# Pre-screen eval

Measures the pre-screen against `fixtures/ads/*.json`, the labeled ads described in the `compliance-rules` skill (`reference/schemas.md` has the `Fixture` shape and metric definitions). The numbers go in the README. They're the evidence that the AI layer helps reviewers instead of adding noise.

## If the harness doesn't exist yet, create it

1. `eval/run.ts` loads every fixture, runs the same `prescreen()` function the app uses, and computes per-rule and overall **precision**, **recall**, **critical misses** (expected high-severity rules not flagged) and the **clean-ad false-alarm rate**.
2. It writes `eval/results/latest.json` and prints a compact table: overall first, then the worst five rules.
3. It compares against `eval/baseline.json` (if present) and **exits 1** when critical misses > 0, or recall or precision drop more than 3 points below the baseline. Otherwise it exits 0.
4. It honors `EVAL_FAST=1`: run the deterministic layer only, or reuse cached LLM responses keyed by a hash of (prompt + ad + model) in `eval/.cache/`. The background hook sets this, so edits don't burn API calls.
5. Add `"eval": "tsx eval/run.ts"` to `package.json` scripts (install `tsx` as a dev dependency).

## Fixture coverage (pairwise)

Don't write fixtures at random. Cover every _pair_ of these dimensions at least once. Every combination of all of them would be 3×7×2×N, but pairwise needs only about 20–25 ads:

- product: personal_loan, credit_card, mortgage_prequal
- channel: email, sms, social, display, landing_page, direct_mail, affiliate_page
- source: in_house, affiliate
- expected outcome: clean, one high-severity rule, one medium-severity rule, several rules

Skip impossible pairs (e.g. affiliate × direct_mail if ClearPath never allows it). `npm run fixtures:check -- --write` validates fixtures and regenerates `fixtures/COVERAGE.md`; fill gaps before adding more of the same. The repo starts with 32 fixtures and complete pairwise coverage.

## Run it

- Full run with live LLM calls: `npm run eval`
- Fast: `EVAL_FAST=1 npm run eval`
- With `$ARGUMENTS`, pass them through (e.g. a single rule ID to filter fixtures).

## Repeats and the holdout set

- **Claude's output varies between runs.** Run each ad `EVAL_REPEATS` times (default 3) in full mode. Report mean precision and recall with their spread, and list **unstable rules**: expected rules flagged in some runs but not all. An unstable critical rule counts as a critical miss.
- **Two sets:** `fixtures/ads` (development: tune against these) and `fixtures/holdout` (report only). Never change a prompt or rule _because of_ a holdout result; if you need to debug a holdout ad, move it to the development set and write a new holdout ad covering the same thing.
- The gate (0 critical misses) applies to the development set. Holdout numbers go in the README next to development numbers.
- Be honest in reports: 43 ads prove the approach, not production quality.

## Interpret the results and act

- **Critical miss:** fix the rule or prompt first. These block shipping.
- **Low precision on a rule:** tighten the pattern, or add `requires` for the context that makes it a real violation. Fewer false alarms means more reviewer throughput.
- **Low recall on an llm-layer rule:** add a short, concrete example to the rule's guidance in the prompt; don't bloat the prompt with every rule for every ad.
- When a fixture's expectation is wrong (the ad is actually fine), fix the fixture and say so in the summary. Never weaken an expectation just to make the gate pass.

## Updating the baseline

Only when the user asks, or after a deliberate improvement: copy `eval/results/latest.json` to `eval/baseline.json` and commit it with the metrics in the commit message.

## Report back

Give a short summary: overall precision, recall, critical misses and false-alarm rate versus the baseline; the two or three rules that moved; and what you changed. Update the "Pre-screen accuracy" section of the README when the numbers change materially.
