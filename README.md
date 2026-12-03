# ClearPath Review

**Live demo:** _coming soon_ · **Take-home for:** marketing-compliance throughput at ClearPath Financial (fictional)

ClearPath's compliance team reviews marketing in Excel and email, and it's bottlenecking growth. ClearPath Review replaces that with structured intake, a two-layer AI pre-screen that points at the exact words and cites the rule, risk-based routing so senior reviewers spend time where the risk is, and a full audit trail. **The AI flags; reviewers decide.**

> Work in progress. See [`PLAN.md`](PLAN.md) for the build plan and [`PROGRESS.md`](PROGRESS.md) for status.

## Running locally

```bash
npm install
bash scripts/claude-setup.sh      # shadcn/ui + Claude Code tooling (optional for running the app)
cp .env.example .env.local        # fill in Anthropic + Supabase keys
# apply supabase/migrations/*.sql then supabase/seed.sql to your Supabase project
npm run dev
```

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run fixtures:check            # validates the 32 labeled test ads
```

## How it was built

- Design grounded in how compliance teams and vendors automate review today: [`docs/RESEARCH.md`](docs/RESEARCH.md)
- Built with Claude Code; the project's MCP servers, hooks and skills are in `.claude/` and `.mcp.json` ([`docs/CLAUDE_KIT.md`](docs/CLAUDE_KIT.md))

_ClearPath Financial, its partners and personas are fictional. Nothing here is legal advice._
