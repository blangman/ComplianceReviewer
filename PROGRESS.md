# Progress

## Done

- Scaffold: Next.js 16.5, React 19, TypeScript, Tailwind 4, ESLint, Prettier; deps for Anthropic SDK, Supabase, zod
- Claude Code kit: MCP servers, hooks, project skills (`.claude/`, `.mcp.json`, `scripts/claude-setup.sh`)
- Domain code: `types.ts`, `rule-catalog.ts` (29 rules), `products.ts`, `routing.ts` + 6 passing tests
- Database: migration (12 tables, enums, append-only audit trigger, approval codes, RLS on) + seed (5 personas, 6 partners, 29 rules, 8 library items), verified on Postgres 16
- Fixtures: 32 labeled ads; complete pairwise coverage; every rule covered (`fixtures/COVERAGE.md`)
- L0 (2026-12-03): shadcn/ui (base-nova) installed; Supabase project created; migration + seed applied with `npm run db:setup`; `npm run db:check` passes
- L1 workflow core (2026-12-03), verified locally end to end in Chromium (submit → request changes → resubmit → approve, CP code issued, activity log complete):
  - `src/lib/db/` server-only client + `submissions.ts` (every write also writes an audit event)
  - Submit (zod, affiliate needs partner, 5,000-char cap, live due-date preview), queue with filters + due badges, My submissions
  - Review page: take review, four decisions (comment required except plain approve; no default choice), comments, earlier versions, decisions, activity log; approval codes
  - Server-side guards: no self-review, senior-routed ads need a senior reviewer, stale-version and double-decision protection
  - `npm run seed:queue` loads 12 fixtures across every status; `src/lib/dates.ts` + tests
- Merged `review-fixes` (2026-12-03): flag kinds, append-only log for every role, review sessions, QA sampling, Postgres functions for every write, metrics view, launch risk, 33 dev + 10 holdout fixtures, simulated history
- PLAN Step 1 (2026-12-03): integrity migration + simulated history (180 ads) applied to Supabase; `npm run db:setup` now tracks applied migrations in `public._migrations` (`-- --with-history` loads the simulated history)
- PLAN Step 2 (2026-12-03), verified locally end to end in Chromium:
  - All writes go through `submit_ad`, `start_review`, `decide_submission`, `resubmit_ad`, `add_comment`; database messages are shown in the UI (`WorkflowError`)
  - Decision form only after "Start review" (opens a timed review session); admins can't review, only marketers submit
  - Launch date required; due preview matches `compute_due_at` (5 PM ET, business day before launch)
  - Queue: Overdue / At risk / On track badges with due time, ordered by `compareQueueItems`; reviewers never see their own submissions; simulated rows excluded

- Deployed (2026-12-03): https://clearpath-review-mu.vercel.app (Vercel project `clearpath-review`, deploys on push to `main`; production env vars set, no DB password). Read-only browser smoke test passes, no console errors
- Real sign-in (2026-12-04), replacing the persona switcher:
  - Migration `20261204010000_sign_in.sql`: bcrypt password hashes (pgcrypto), `user_sessions` (SHA-256 token hashes, 7 days, ended on sign-out), `login_attempts` (10 failures / 15 min lockout), `signed_in` / `signed_out` audit events
  - `/login` with demo accounts, `src/proxy.ts` redirects signed-out visitors, `currentUser()` checks the session in the database on every page and action, role-based nav, sign out
  - Verified: `supabase/tests/sign_in.sql` on local Postgres; 10-step browser test (redirects, wrong password, replayed cookie after sign-out, forged token, `next=` open-redirect guard)
- Create an account (2026-12-04): `/signup` (`sign_up()`: new accounts are marketers, validated in the database, 30 sign-ups/hour cap) and admin **People** page (`/admin/people`, `set_user_role()`: admins only, not yourself, demo accounts locked, `role_changed` audit event). Verified with DB tests and a 9-step browser test (one "E2E Test Account" left in the shared database)
- Batch intake (2026-12-04): `/submit/batch` takes up to 25 ads with shared product, source, partner and launch date, typed in or imported from CSV (header-mapped columns, quoted multi-line copy, channel aliases, template download). `submit_batch()` is all-or-nothing and names the failing ad; each ad stays its own submission (own review, flags, decision); `/batches/[id]` shows status per ad; batch name shown in queues. Verified: `supabase/tests/batches.sql`, CSV unit tests, browser test (left the demo batch "Spring refresh campaign", 3 ads, in the queue)
- Metrics page (2026-12-04): `/metrics` for every signed-in role. Seven headline tiles (simulated vs baseline, with each baseline figure's source), median-time-to-decision trend by submission week (SVG line, crosshair + keyboard, table view, baseline reference line), three-column before/after table (baseline · simulated · live, live grayed below 20 decided), by-queue table, fast-lane QA escape rate. Pure aggregation in `src/lib/metrics/summary.ts` with tests
- DESIGN.md: auto-clear with weekly sampled QA written up as a roadmap policy, gated on the eval, off by default
- Rules engine (2026-12-04): `src/lib/prescreen/deterministic.ts` checks 27 of 30 rules (keyword, pattern and product-sheet checks) and emits both flag kinds (present: verbatim quote; missing: element + anchor, `absence_confirmed`). Runs on every submit, batch and resubmit through `prescreen()` → `record_prescreen` with `llm_status: "skipped"` (so no fast lane until Claude runs). New migration: one pre-screen per version. Review page: highlights linked to flags, "Found in the ad" / "Missing from the ad", Accept / Dismiss (reason required) / Undo, route explanation; decision options the database would refuse are disabled with the reason. Read-only `/rules` page. 22 waiting live ads backfilled (`npm run prescreen:backfill`)
  - Eval (`npm run eval`, rules-only; baseline saved): development 100% precision, 96% recall, 0 critical misses, 0% clean-ad false alarms (only misses: AFF-UNAPPROVED-CLAIM, Claude-only). Holdout (never tuned against): 100% precision, 77% recall, 3 critical misses on paraphrases ("everyone gets approved"-style wording) — the gap the Claude layer is for
  - Two development fixtures gained AFF-STALE-TERMS (affiliate quotes intro APR with no "as of" date, which rules.md says to flag)
  - Verified: 43 unit tests, `supabase/tests/prescreen.sql`, 8-step browser test (submit → flags → senior-only → dismiss needs reason → accept blocks approval → request changes → activity log → rules page)
- Claude pre-screen (2026-12-04): `src/lib/prescreen/llm.ts` (model from `PRESCREEN_MODEL`, default `claude-haiku-5-5`; ad inside `<ad_text>` with a content-not-instructions rule and the closing tag neutralized; structured output for both flag kinds; only in-scope rules kept, severity from the catalog, quotes verified; 25 s timeout, 1 retry; any failure → `llm_status: "unavailable"`, logged with its reason). `prescreenWithClaude()` unions with the rules engine (never removes its flags). Per-submitter hourly limit (`PRESCREEN_RATE_LIMIT_PER_HOUR`, logged as a skipped run). Review page says when and why Claude didn't run; Claude flags show confidence. Eval full mode: 3 runs per ad, cached responses, spread, unstable rules, unstable critical = miss
  - Verified: 51 unit tests (no API), browser test with Claude unavailable (notice shown, flags kept, no fast lane)
  - Eval (Haiku 5.5, 3 runs, baseline `eval/baseline-claude-haiku-5-5.json`): dev recall 99%, precision 86%, 0 critical misses; holdout recall 85% (rules only 77%), precision 89%, 2 critical misses. First run had dev precision 69%: fixed by limiting Claude to judgment rules and dropping Claude flags on words the engine already flagged

- QA sample tab (2026-12-04): `/qa` for senior reviewers (admins read only). Pending fast-lane samples with Confirm approval / Record defect (notes required); the approver can't QA their own approval; checked samples listed, simulated ones tagged. Migration `20261204050000_qa_once.sql`: a sample completes once, a defect needs notes. Fixed the Metrics "QA open" count (it counted null outcomes; the column defaults to `pending`)
  - Verified: `supabase/tests/qa.sql` on a throwaway local Postgres; page loads as Priya with no console errors. Not yet clicked through end to end (no live pending sample)

- QA migration applied to Supabase with `npm run db:setup` (2026-12-04). Test ads on the live site: 3 open ones rejected as test data through the workflow (the append-only log means they can't be deleted)
- README rewritten (2026-12-04): tour, safeguards, what's not built; RESEARCH.md marks the library, self-check and evidence pack as roadmap

- Final fixes (2026-12-04), from the live demo check (8/8 steps passed, no console errors):
  - Word-level diff on resubmission (`src/lib/workflow/diff.ts` + tests; short shared fragments fold into the edit so rewrites read as one removed and one added block), shown above the pre-screen
  - "On track" badge no longer clipped in the submission details
  - Removed the simulated before/after headline (Metrics tiles, trend chart, simulated column; README and DESIGN.md tables): its assumptions credited the unbuilt marketer self-check. Metrics now leads with live demo numbers next to the baseline as a reference; per-queue and escape-rate figures stay, labeled simulated

## In progress

- None

## Next

- Re-run the live check after deploy; reset the Supabase DB password

## Decisions

- No before/after throughput claim (2026-12-04): the simulated "after" assumed features not built; shown live numbers + baseline reference instead
- Reviewer-first product; marketer self-check is the "fewer rounds" lever (L4)
- AI flags, humans decide; fast lane still needs a human click (post-use sampling is a stretch admin policy). 2026-12-04: auto-clearing 90% of ads was considered and dropped: only 20–40% of eval ads come back flag-free, and one of those is a high-severity Reg B miss
- Risk-factor routing modeled on FINRA Regulatory Notice 26-14 factors, adapted for a consumer lender
- Real sign-in (2026-12-04) instead of a persona switcher: passwords and sessions checked in Postgres (`sign_in`, `session_user_for`, `sign_out`), no new secret needed; demo accounts share `clearpath-demo`. All DB access server-side with the service role; RLS on with no policies
- Two-layer pre-screen: deterministic rules first, Claude second; quotes verified server-side
- Writes go through supabase-js without a DB transaction; ordering keeps partial failures harmless (orphan submission is deleted if its version insert fails). Move to RPC functions if this matters
- `npm test` glob is quoted so Node expands it (the shell was skipping nested test files)
