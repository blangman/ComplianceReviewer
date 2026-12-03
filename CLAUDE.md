@AGENTS.md

# ClearPath Review

A reviewer-first marketing-compliance tool for **ClearPath Financial** (fictional consumer lender: personal loans, a credit card, mortgage prequalification). Marketers and affiliates submit ads; a two-layer pre-screen (deterministic rules, then Claude) flags issues with quotes, citations and fixes; risk-factor routing sends each ad to the fast lane, standard or senior queue; reviewers decide; everything is logged.

Take-home: due **2026-12-04 12:00 ET**. Deliverables: deployed URL + this repo. Ship a working slice over breadth.

## Non-negotiables

- **AI flags, humans decide.** No auto-approval. Every approval is a reviewer action with an audit event.
- **Every flag quotes the ad verbatim**; the server drops any quote not found in the text.
- **Secrets stay server-side.** Anthropic and Supabase service-role keys are used only in server code (`import "server-only"`). The browser never talks to Supabase directly. RLS is on with no policies.
- **Fictional everything.** No real lenders' names or ad copy. Not legal advice; the UI says so.

## Where things live

- Plan and status: `PLAN.md` (levels L1–L4), `PROGRESS.md` (update at each milestone)
- Domain code: `src/lib/prescreen/` — `types.ts`, `rule-catalog.ts`, `products.ts`, `routing.ts` (pure, tested)
- Database: `supabase/migrations/`, `supabase/seed.sql` (demo personas, partners, rules, library)
- Test ads: `fixtures/ads/*.json` (32, labeled), `fixtures/COVERAGE.md`
- Domain rulebook: `.claude/skills/compliance-rules/` (loads automatically on prescreen paths)
- Industry research behind the design: `docs/RESEARCH.md`

## Commands

- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test`
- `npm run fixtures:check -- --write` validates fixtures and regenerates COVERAGE.md
- `npm run eval` pre-screen eval (built in L3; honors `EVAL_FAST=1`)
- Skills: `/demo-check [url]`, `/ship [msg]`, `/eval-prescreen`

## Conventions

- Next.js App Router, server components by default; mutations via server actions; validate inputs with zod.
- Supabase access only through `src/lib/db/` (server-only client using `SUPABASE_SERVICE_ROLE_KEY`).
- Every state change writes an `audit_events` row in the same server action.
- Anthropic calls only in `src/lib/prescreen/llm.ts`; log each call to `prescreen_runs` (model, prompt hash, tokens, cost, latency).
- UI: shadcn/ui + Tailwind; use the frontend-design skill for new screens. Demo personas via a role switcher (no real auth).
- Keep `PROGRESS.md` current: Done / In progress / Next / Decisions.
