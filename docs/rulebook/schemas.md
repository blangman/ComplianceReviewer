# Shared schemas

The source of truth is code, not this file:

| What                                                        | Where                                                                                                     |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Domain types (`Rule`, `Flag`, `Fixture`, `RiskAssessment`…) | `src/lib/prescreen/types.ts`                                                                              |
| Rule IDs, severities, scope, citations                      | `src/lib/prescreen/rule-catalog.ts` (mirrors `rules.md`)                                                  |
| Product terms for "available terms" checks                  | `src/lib/prescreen/products.ts` (mirrors `products.md`)                                                   |
| Risk-factor routing                                         | `src/lib/prescreen/routing.ts` (`assessRisk`)                                                             |
| Database schema and workflow functions                      | `supabase/migrations/` (init + integrity_and_throughput); `supabase/seed.sql`; tests in `supabase/tests/` |
| Launch dates, at-risk, queue order                          | `src/lib/workflow/launch-risk.ts`                                                                         |
| Throughput baseline for before/after                        | `src/lib/metrics/baseline.ts`; simulated history in `supabase/simulated_history.sql`                      |
| Fixture validation and coverage                             | `eval/validate-fixtures.ts`, `fixtures/COVERAGE.md`                                                       |

## Routing (risk factors, after FINRA Regulatory Notice 26-14)

| Factor                                             | Points                                                                                                                     |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Content flags (non-dismissed)                      | high 40, medium 15, low 5 each, capped at 60                                                                               |
| Product                                            | mortgage +15, credit card +10, personal loan +5                                                                            |
| Source                                             | affiliate +15                                                                                                              |
| States rates, payments or fees                     | +10                                                                                                                        |
| Channel                                            | direct mail, email, SMS +10; landing page, affiliate page, social, display +5                                              |
| Submitter history                                  | first-pass rate < 50% → +10; > 90% with ≥ 10 decided → −10, **only if the ad has no flags** (QA defects count as failures) |
| Recent issues for this product + channel (30 days) | +5                                                                                                                         |

Score is clamped to 0–100. **≥ 60 → senior, 25–59 → standard, < 25 → fast lane. Any high-severity flag forces senior.** The breakdown is stored on the submission (`risk_breakdown`) and shown to reviewers.

**Safety floors (also enforced in `record_prescreen`):** any high flag → senior; AI pass not `ok` → never fast lane. **The fast lane always needs a human approval**; `decide_submission` sends a random `qa_sample_rate` share (default 10%) of fast-lane approvals to a senior reviewer for QA. `routing_policies.mode = post_use_sampling` is a roadmap option, not used.

## Flags

`kind = 'present'`: `quote` required and verified verbatim (offsets stored). `kind = 'missing'`: `missing_element` required; `quote` is an optional verbatim anchor. `verification`: `verbatim` | `absence_confirmed` | `unverified`. Each rule's `flag_kind` is `present`, `missing` or `anchored_missing`.

## Writes

Only through the Postgres functions (`supabase.rpc`): `submit_ad`, `resubmit_ad`, `record_prescreen`, `start_review`, `set_flag_disposition`, `add_human_flag`, `decide_submission`, `complete_qa_sample`, `add_comment`. Each writes its `audit_events` row in the same transaction and enforces separation of duties. `audit_events` is append-only for every app role, and its timestamps are set by the database.

## Throughput metrics (`v_submission_metrics`)

Time to decision (`cycle_hours`), time in queue (`queue_wait_hours`), `rounds`, `reviewer_minutes` (review sessions, each capped at 45 min), `first_pass`, `on_time` (decided before `due_at`). Ads per reviewer-week = 25 focused hours ÷ reviewer minutes per ad. Label simulated rows (`is_simulated`) and baseline figures (survey vs assumption) everywhere they appear.

## Tables

`app_users` (demo accounts, bcrypt password hashes), `user_sessions`, `login_attempts`, `partners`, `rules`, `submissions` (route, risk score and breakdown, approval code), `versions`, `prescreen_runs` (model, prompt hash, rules version, tokens, cost, latency), `flags` (kind present/missing, layer det/llm/human, disposition open/accepted/dismissed with required dismiss reason), `decisions`, `comments`, `library_items` (approved claims and disclosures), `routing_policies` (incl. `qa_sample_rate`), `review_sessions`, `qa_samples`, `audit_events` (append-only, enforced by trigger).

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
