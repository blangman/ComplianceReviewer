# Progress

## Done

- Scaffold: Next.js 16.5, React 19, TypeScript, Tailwind 4, ESLint, Prettier; deps for Anthropic SDK, Supabase, zod
- Claude Code kit: MCP servers, hooks, project skills (`.claude/`, `.mcp.json`, `scripts/claude-setup.sh`)
- Domain code: `types.ts`, `rule-catalog.ts` (29 rules), `products.ts`, `routing.ts` + 6 passing tests
- Database: migration (12 tables, enums, append-only audit trigger, approval codes, RLS on) + seed (5 personas, 6 partners, 29 rules, 8 library items), verified on Postgres 16
- Fixtures: 32 labeled ads; complete pairwise coverage; every rule covered (`fixtures/COVERAGE.md`)

## In progress

- L0 local setup (shadcn init runs in `scripts/claude-setup.sh`)

## Next

- L1 workflow core (see PLAN.md)

## Decisions

- Reviewer-first product; marketer self-check is the "fewer rounds" lever (L4)
- AI flags, humans decide; fast lane still needs a human click (post-use sampling is a stretch admin policy)
- Risk-factor routing modeled on FINRA Regulatory Notice 26-14 factors, adapted for a consumer lender
- Demo personas instead of auth; all DB access server-side with the service role; RLS on with no policies
- Two-layer pre-screen: deterministic rules first, Claude second; quotes verified server-side
