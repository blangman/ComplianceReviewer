# ClearPath Review

**Live demo:** https://clearpath-review-mu.vercel.app · **Take-home for:** marketing-compliance throughput at ClearPath Financial (fictional)

ClearPath's compliance team reviews marketing in Excel and email, and it's bottlenecking growth. ClearPath Review replaces that with structured intake, a two-layer AI pre-screen that points at the exact words and cites the rule, risk-based routing so senior reviewers spend time where the risk is, and a full audit trail. **The AI flags; reviewers decide.**

**Sign in** with any demo account (all fictional; password `clearpath-demo`):

| Account | Role | Try |
| --- | --- | --- |
| maya.chen@clearpath.example | Marketer | Submit an ad, resubmit after changes |
| leo.park@clearpath.example | Marketer (affiliates) | Submit affiliate copy |
| jordan.ellis@clearpath.example | Reviewer | Work the queue, decide |
| priya.raman@clearpath.example | Senior reviewer | Senior queue, QA spot-checks |
| sam.ortiz@clearpath.example | Admin | Rules and library |

Use a private window (or sign out) to switch accounts. You can also **create your own account** (it starts as a marketer; sign in as Sam and use **People** to make it a reviewer).

> Work in progress. See [`PLAN.md`](PLAN.md) for the build plan and [`PROGRESS.md`](PROGRESS.md) for status.

## Throughput: before and after

|                                | Excel and email (baseline) | ClearPath Review (simulated) |
| ------------------------------ | -------------------------- | ---------------------------- |
| Time to decision               | 4.5 days                   | 1.5 days (median 1.0)        |
| Reviewer minutes per ad        | 38                         | 15.5                         |
| Review rounds per ad           | 2.4                        | 1.4                          |
| Approved on first pass         | 35%                        | 63%                          |
| Decided before launch deadline | 70%                        | 94%                          |
| Ads per reviewer-week          | ~39                        | ~97                          |

Neither column is measured. The baseline's 4.5 days comes from an industry survey; its other figures are stated assumptions (`src/lib/metrics/baseline.ts`). The new-workflow column is 8 weeks of **simulated** operation under conservative assumptions (`scripts/simulate-history.ts`). The live metrics page shows real demo activity separately. How it works and why: [`docs/DESIGN.md`](docs/DESIGN.md).

## Running locally

```bash
npm install
bash scripts/claude-setup.sh      # shadcn/ui + Claude Code tooling (optional for running the app)
cp .env.example .env.local        # fill in Anthropic + Supabase keys
# apply supabase/migrations/*.sql, then supabase/seed.sql, then (optional) supabase/simulated_history.sql
npm run dev
```

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run fixtures:check            # validates the 43 labeled test ads (33 development + 10 holdout)
# database guardrail tests: see supabase/tests/README.md
```

## How it was built

- Design decisions, safeguards, limits and roadmap: [`docs/DESIGN.md`](docs/DESIGN.md)
- Design grounded in how compliance teams and vendors automate review today: [`docs/RESEARCH.md`](docs/RESEARCH.md)
- Built with Claude Code; the project's MCP servers, hooks and skills are in `.claude/` and `.mcp.json` ([`docs/CLAUDE_KIT.md`](docs/CLAUDE_KIT.md))

_ClearPath Financial, its partners and staff are fictional. Nothing here is legal advice._
