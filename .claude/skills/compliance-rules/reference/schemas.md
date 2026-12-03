# Shared schemas

The source of truth is code, not this file:

| What                                                        | Where                                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Domain types (`Rule`, `Flag`, `Fixture`, `RiskAssessment`…) | `src/lib/prescreen/types.ts`                                       |
| Rule IDs, severities, scope, citations                      | `src/lib/prescreen/rule-catalog.ts` (mirrors `rules.md`)           |
| Product terms for "available terms" checks                  | `src/lib/prescreen/products.ts` (mirrors `products.md`)            |
| Risk-factor routing                                         | `src/lib/prescreen/routing.ts` (`assessRisk`)                      |
| Database schema                                             | `supabase/migrations/*_init.sql`; demo data in `supabase/seed.sql` |
| Fixture validation and coverage                             | `eval/validate-fixtures.ts`, `fixtures/COVERAGE.md`                |

## Routing (risk factors, after FINRA Regulatory Notice 26-14)

| Factor                                             | Points                                                                        |
| -------------------------------------------------- | ----------------------------------------------------------------------------- |
| Content flags (non-dismissed)                      | high 40, medium 15, low 5 each, capped at 60                                  |
| Product                                            | mortgage +15, credit card +10, personal loan +5                               |
| Source                                             | affiliate +15                                                                 |
| States rates, payments or fees                     | +10                                                                           |
| Channel                                            | direct mail, email, SMS +10; landing page, affiliate page, social, display +5 |
| Submitter history                                  | first-pass rate < 50% → +10; > 90% with ≥ 10 decided → −10                    |
| Recent issues for this product + channel (30 days) | +5                                                                            |

Score is clamped to 0–100. **≥ 60 → senior, 25–59 → standard, < 25 → fast lane. Any high-severity flag forces senior.** The breakdown is stored on the submission (`risk_breakdown`) and shown to reviewers.

The fast lane still needs a human approval click by default. `routing_policies.mode = post_use_sampling` (admin setting, stretch goal) lets low-risk categories go live and be spot-checked afterwards at `sample_rate`.

## Tables

`app_users` (demo personas), `partners`, `rules`, `submissions` (route, risk score and breakdown, approval code), `versions`, `prescreen_runs` (model, prompt hash, rules version, tokens, cost, latency), `flags` (layer det/llm/human, disposition open/accepted/dismissed with required dismiss reason), `decisions`, `comments`, `library_items` (approved claims and disclosures), `routing_policies`, `audit_events` (append-only, enforced by trigger).

All tables have RLS enabled with no policies: only the server (service-role key) reads or writes.

## Eval metrics (per rule and overall)

- **Recall** = expected rule IDs flagged ÷ expected rule IDs.
- **Precision** = flagged rule IDs that were expected ÷ flagged rule IDs.
- **Critical misses** = expected **high**-severity rules not flagged. The gate is **0**.
- **Clean-ad false-alarm rate** = clean fixtures with any flag ÷ clean fixtures.
- Matching is by `ruleId` per fixture. `quoteHint` is advisory, for debugging.

## Live AI-quality metrics (from reviewer actions)

- **Flag acceptance** = accepted ÷ (accepted + dismissed) per rule, a precision proxy. Rules with low acceptance are surfaced for tuning.
- **AI catch rate** = AI flags accepted ÷ (AI flags accepted + human-added issues), a recall proxy: "the pre-screen catches X% of what reviewers flag".
