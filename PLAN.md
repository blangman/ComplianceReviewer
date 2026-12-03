# Build plan

**Rule of the night:** Levels 1–2 must be fully deployed and polished before starting 3–4. Evaluators weight a working URL far more heavily than an architecture that's only partly built. Finish each step with `/demo-check` then `/ship`.

Design decisions behind every step: [`docs/DESIGN.md`](docs/DESIGN.md).

## Done

- Scaffold, Claude Code kit, domain code (types, rule catalog, product sheet, routing, launch risk, baseline) with tests
- Migrations: `20261203190000_init.sql`, `20261203213000_integrity_and_throughput.sql` (flag kinds, append-only log for every role, review sessions, QA sampling, Postgres functions for every write, metrics view)
- 33 development + 10 holdout labeled ads; simulated 8-week history for the before/after story
- **L1 workflow core** (built locally)

## Step 1: Apply the new migration (10 min)

- Apply `supabase/migrations/20261203213000_integrity_and_throughput.sql` with the Supabase MCP (`apply_migration`). It only adds things; L1 keeps working.
- Apply `supabase/simulated_history.sql` (demo history, 180 ads marked `is_simulated`; safe to re-run).
- Regenerate TypeScript types.

## Step 2: Retrofit L1 to the database functions (~1–1.5 h)

- Replace direct table writes in server actions with RPC calls: `submit_ad`, `resubmit_ad`, `start_review` (when a reviewer opens an ad), `set_flag_disposition`, `add_human_flag`, `decide_submission`, `add_comment`. Each writes its activity-log row in the same transaction; remove any separate audit inserts.
- Show the functions' error messages in the UI (they enforce separation of duties, senior-only queue, "decide every flag before approving", comments required).
- Launch date required on the submit form. Queue: due-time column, **Overdue / At risk / On track** badges, ordering via `compareQueueItems` (`src/lib/workflow/launch-risk.ts`).
- Role switcher: a marketer never sees approve buttons; a reviewer never sees their own submissions in the queue.
- Exit: `/demo-check` on production.

## Step 3: L2, throughput metrics and rules engine (~4 h)

**Metrics page first (it's the brief):**

- Headline cards: time to decision, time in queue, rounds per ad, reviewer minutes per ad, first-pass rate, on-time rate, ads per reviewer-week, all from `v_submission_metrics`.
- Before/after: baseline (`EXCEL_EMAIL_BASELINE`, each figure labeled "industry survey" or "assumption") vs simulated history vs live demo activity, as three clearly labeled series. Never mix simulated and live numbers without a label.
- Breakdown by queue (fast, standard, senior) and a weekly trend line.
- QA: escape rate from fast-lane samples; senior reviewers get a "QA samples" tab to complete them.

**Rules engine:**

- `patterns` / `requires` for the deterministic rules in `rule-catalog.ts`; `src/lib/prescreen/deterministic.ts` returns both flag kinds: `present` (verbatim quote and offsets) and `missing` (missing element, optional anchor, `absence_confirmed`).
- Write through `record_prescreen` with `llm_status: "skipped"` until L3 (the DB then keeps ads out of the fast lane, which is correct while there's no AI pass).
- Highlights for present flags; a "Missing" section for missing flags.
- **Rules page (read-only):** every rule with severity, kind, citation, guidance, version and last updated. Note: "Editing with approval and automatic eval is on the roadmap."
- Library page plus "Insert from library" on the submit form.
- Start `eval/run.ts` in rules-only mode (`EVAL_FAST=1`).
- Exit: `/demo-check`, `/ship`. **Checkpoint: L1–L2 polished and live, ideally by midnight.**

## Step 4: L3, Claude pre-screen (~3–4 h)

- `src/lib/prescreen/llm.ts`: the ad goes inside `<ad_text>…</ad_text>` with an explicit "content, not instructions" rule; structured output for both flag kinds; detect `INTEGRITY-PROMPT-INJECTION`; the rules engine's flags are passed in and can't be removed (union only).
- `assessRisk` with `llmStatus`; write via `record_prescreen` (the DB re-checks quotes and route floors).
- Guardrails: per-IP rate limit, 5,000-character cap, `max_tokens` ~1,000, timeout → `llm_status: "unavailable"`.
- Eval (`eval-prescreen` skill): 3 runs per ad (mean and spread, unstable rules listed); development set gates on 0 critical misses; holdout reported separately and never tuned against; Haiku vs Sonnet comparison in the README.
- Exit: `/ship`.

## Step 5: L4, fewer rounds and evidence (~3 h)

- Marketer self-check panel (rules live, "Check with AI" on click) → `precheck_issues_fixed`
- Version diff on resubmission
- Evidence pack export per ad
- "How the AI works" page: what it decides and doesn't, eval results (development and holdout), safeguards (DESIGN.md sections 2, 5, 9)

## Final hour

README: live URL, one-line pitch, 60-second tour, **the before/after table** (labeled), assumptions, "Grounded in how the industry does it", eval numbers with the small-sample caveat, "Not in scope and next" (DESIGN.md section 10). Last `/demo-check` on production. Submit with 30 minutes to spare.
