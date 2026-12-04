# ClearPath Review

Guidance for AI coding agents (this project was built with Claude Code). Humans: start with [README.md](README.md) and [docs/DESIGN.md](docs/DESIGN.md).

A reviewer-first marketing-compliance tool for ClearPath Financial (a fictional consumer lender: personal loans, a credit card, mortgage prequalification). Marketers and affiliates submit ads; a two-layer pre-screen (deterministic rules, then Claude) flags issues with quotes, citations and fixes; risk-factor routing sends each ad to the fast lane, standard or senior queue; reviewers decide; everything is logged.

## Invariants

- **The AI flags, a person decides.** No auto-approval. Every approval is a reviewer action with an audit event.
- **Two kinds of flag:** `present` flags quote the ad verbatim (the database drops any quote not found); `missing` flags name the missing element, with an optional verbatim anchor.
- **The fast lane still needs a human approval.** High-severity flags force the senior queue; no Claude pass means no fast lane; 10% of fast-lane approvals are QA-sampled by a senior reviewer.
- **Ad text is untrusted input to Claude:** delimit it, treat it as content only, flag injection attempts (`INTEGRITY-PROMPT-INJECTION`), and never let Claude remove rules-engine flags.
- **Secrets stay server-side.** Anthropic and Supabase service-role keys are used only in server code (`import "server-only"`). The browser never talks to Supabase. RLS is on with no policies.
- **Fictional everything.** No real lenders' names or ad copy. Not legal advice; the UI says so.
- **Simulated or assumed numbers are always labeled**, and there is no before-and-after throughput claim.

## Where things live

- Pre-screen: `src/lib/prescreen/` (`types.ts`, `rule-catalog.ts`, `rule-text.ts`, `products.ts`, `routing.ts`, `deterministic.ts` rules engine, `llm.ts` Claude layer, `prescreen.ts` entry point); pure and tested
- Rulebook (rules, product sheet, schemas): `docs/rulebook/`
- Workflow: `src/lib/workflow/` (launch-risk due dates and queue order, version diff); metrics: `src/lib/metrics/`
- Database: `supabase/migrations/`, `supabase/seed.sql`, guardrail tests in `supabase/tests/`; demo history from `scripts/simulate-history.ts`
- Test ads: `fixtures/ads/` (development) and `fixtures/holdout/` (never tune against); eval in `eval/`
- Design decisions and decision log: `docs/DESIGN.md`; industry research: `docs/RESEARCH.md`

## Commands

- `npm run dev` · `npm run build` · `npm run lint` · `npm run typecheck` · `npm test`
- `npm run fixtures:check -- --write` validates fixtures and regenerates `fixtures/COVERAGE.md`
- `npm run eval` (add `EVAL_FAST=1` for rules only) · `npm run db:setup` · `npm run db:check`

## Conventions

- Next.js App Router (this version differs from older ones: read `node_modules/next/dist/docs/` before using an API), server components by default, mutations via server actions, inputs validated with zod.
- Supabase access only through `src/lib/db/` (server-only client with the service-role key).
- **All writes go through Postgres functions** called with `supabase.rpc()`. Each writes its audit event in the same transaction and enforces roles and separation of duties. Never write workflow tables directly from app code; show the functions' error messages in the UI.
- Anthropic calls only in `src/lib/prescreen/llm.ts`; each call is logged to `prescreen_runs` (model, prompt hash, tokens, cost, latency).
- After changing rules, the prompt, the model or fixtures, run the eval and compare with the saved baseline.
- `currentUser()` in `src/lib/session.ts` is the only way to get the signed-in user.
