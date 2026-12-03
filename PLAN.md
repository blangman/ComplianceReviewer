# Build plan

Four levels, each deployable on its own. Finish a level with `/demo-check` then `/ship` before starting the next. If a level runs more than an hour over, cut scope inside it rather than skipping the ship.

**Already done (initial commit):** Next.js 16 + TypeScript + Tailwind scaffold; Claude Code kit; domain types, rule catalog, product sheet; `assessRisk` routing with tests; Supabase migration + seed (verified on Postgres 16); 32 labeled fixtures with complete pairwise coverage.

## L0 — Local setup (you, ~15 min)

- `npm install`, `bash scripts/claude-setup.sh` (installs shadcn/ui + base components, playwright-cli, plugins, vendor skills)
- `.env.local` from `.env.example`; Supabase: apply migration + seed (Supabase MCP `apply_migration`, or SQL editor); `vercel link`, env vars, `vercel deploy --prod`

## L1 — Workflow core (target: ~4h)

Goal: Excel + email replaced. Intake → queue → review → decision → activity log, with approval codes.

- `src/lib/db/`: server-only Supabase client (service role); generated types (`supabase gen types` via MCP)
- Role switcher (Maya marketer, Jordan reviewer, Priya senior reviewer, Sam admin) stored in a cookie
- **Submit** form: title, product, channel, source, partner (required if affiliate), launch date, content. zod-validated. Creates submission + version 1 + audit event. Due date = launch date − 2 business days (or +3 business days if none)
- **Queue**: table sorted by due date, filters (status, route, product, partner), due-soon badges
- **Review** page: ad content, metadata, comments, actions Approve / Approve with changes / Request changes / Reject (comment required for the last three). Approve issues `next_approval_code()`
- **Resubmit** as marketer → version 2 (diff comes in L4)
- **Activity log** per submission (from `audit_events`)
- Seed the queue: script `scripts/seed-queue.ts` loads ~10 fixtures as submissions across statuses/personas
- Exit: `/demo-check` submit → review → request changes → resubmit → approve works on the deployed URL

## L2 — Rules engine + library (target: ~3h)

Goal: reviewers start from a marked-up ad.

- Add `patterns` / `requires` to `rule-catalog.ts` for the deterministic rules (trigger terms, guarantee, no credit check, free/no fees, instant, superlatives, urgency, promo-rate context, NMLS/EHO, CAN-SPAM/TCPA elements, affiliate disclosure, available-terms number checks against `products.ts`)
- `src/lib/prescreen/deterministic.ts` → `Flag[]` with offsets; run on submit and resubmit; store flags
- Highlight flags inline in the review page; flag sidebar with rule title, citation, explanation, suggested fix
- **Library** page (approved claims and disclosures); "Insert from library" on the submit form; verbatim library text satisfies `requires`
- Start `eval/run.ts` in deterministic-only mode so `EVAL_FAST=1 npm run eval` works (see `eval-prescreen` skill)
- Exit: fixtures eval (det-only) runs; highlights render; `/ship`

## L3 — Claude pre-screen + routing (target: ~4h) — the core pitch

- `src/lib/prescreen/llm.ts`: Anthropic SDK, structured output (tool use / JSON schema) matching `Flag`; pass the ad, metadata, relevant rules (filtered by product/channel/source) and the deterministic flags to avoid duplicates; verify quotes; low temperature; cache by hash(prompt + ad + model); log to `prescreen_runs`
- Model: develop on Haiku; compare Haiku vs Sonnet on the eval and pick by numbers (record in README)
- `assessRisk` on every submit/resubmit (`hasRateTerms` from the deterministic layer; submitter stats and recent issues from the DB); store `route`, `risk_score`, `risk_breakdown`
- Queue shows route chips and a "why this route" breakdown
- Guardrails: per-IP rate limit on pre-screen, 5,000-char input cap, `max_tokens` ~1,000, timeouts with graceful "AI unavailable — rules only" fallback
- `npm run eval`: full harness with precision, recall, critical misses (gate 0), clean false-alarm rate; write `eval/baseline.json`
- Exit: eval gate passes; demo ad from `/demo-check` gets the expected flags and routes to senior; `/ship`

## L4 — Fewer rounds + evidence (target: ~3–4h)

- **Marketer self-check** panel on the submit form: deterministic checks live as they type; "Check with AI" button; record `precheck_issues_fixed`
- **Version diff** on resubmission (reviewer sees only what changed)
- Flag actions: Accept / Dismiss (reason required) / **Add issue** (human flag); "Save to library" from approved text
- **Metrics** page: cycle time, items per reviewer, first-pass approval rate, queue by route, top violations, flag acceptance per rule, AI catch rate, AI cost per ad
- **Evidence pack** export per submission (versions, diffs, flags + dispositions, decisions, reviewers, timestamps, model/prompt/rules versions)
- **How the AI works** page: model, what it decides and doesn't, eval results, human oversight, versioning; "not legal advice"
- Exit: full `/demo-check` on production; `/ship`

## Stretch (only if ahead)

Routing-policy admin (post-use sampling for low-risk categories) · partner scorecard · "check a live affiliate URL" against its approved version

## Final hour

README top: live URL, one-line pitch, 60-second tour with persona links, assumptions, "Grounded in how the industry does it" (see `docs/RESEARCH.md`), eval numbers, architecture sketch, what's next. Last `/demo-check` on production. Submit with 30 minutes of buffer.
