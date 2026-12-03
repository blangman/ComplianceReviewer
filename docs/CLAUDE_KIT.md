# Claude Code kit for the ClearPath take-home

Drop-in MCP servers, hooks and skills for a Next.js + Supabase + Vercel + Anthropic API build of the compliance-review tool.

## Install (about 5 minutes)

```bash
# from your project root (after `npx create-next-app@latest`)
cp -R /path/to/clearpath-claude-kit/.claude /path/to/clearpath-claude-kit/.mcp.json .
bash /path/to/clearpath-claude-kit/setup.sh
export SUPABASE_PROJECT_REF=xxxxxxxxxxxx
claude            # approve the project MCP servers, then /mcp → Authenticate supabase + vercel
```

Commit `.mcp.json` and `.claude/`. Evaluators who open the repo will see how you worked, and that counts in your favor on an AI-forward take-home.

## What's in it

```
.mcp.json                         5 MCP servers, project-scoped
.claude/settings.json             permissions, hooks, plugins, deadline
.claude/hooks/                    5 Node hook scripts (no jq needed)
.claude/skills/compliance-rules/  domain rulebook + product sheet + shared schemas
.claude/skills/eval-prescreen/    build/run the precision-recall eval
.claude/skills/demo-check/        /demo-check: walk the golden path in a browser
.claude/skills/ship/              /ship: preflight → push → verify deploy → smoke test
.claude/skills/systematic-debugging/            root-cause-first debugging (obra/superpowers, MIT)
.claude/skills/verification-before-completion/  evidence before "done" (obra/superpowers, MIT)
setup.sh                          installs the CLI tools, plugins and vendor skills
```

## MCP servers (`.mcp.json`)

| Server                          | Why it's here                                                                                                                                        | Notes                                                                                                                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **next-devtools** (Vercel)      | Connects Claude to your _running_ dev server: live compile errors, routes and logs, so it can check that code compiles without running `next build`. | Needs Next.js 16+ and `npm run dev` running.                                                                                                                                                                           |
| **context7**                    | Current, version-specific docs for Supabase, shadcn, Tailwind and the AI SDK, so Claude invents fewer APIs.                                          | Works without a key; `npx ctx7 setup --claude` gets higher rate limits. Next.js 16 also ships its own docs in `node_modules`.                                                                                          |
| **shadcn** (official)           | Browse, search and install shadcn/ui components by name instead of guessing props.                                                                   | `npx shadcn@latest mcp`.                                                                                                                                                                                               |
| **supabase** (official, hosted) | Tables, migrations, generated TypeScript types, logs and advisors.                                                                                   | Scoped with `project_ref` (which also disables account-level tools) and trimmed to four feature groups. `execute_sql` and `apply_migration` require approval each time. Add `&read_only=true` once the schema settles. |
| **vercel** (official)           | Deployments, build logs and docs search: Claude can fix a failed deploy on its own.                                                                  | OAuth via `/mcp`.                                                                                                                                                                                                      |

Tool search is on by default in Claude Code, so MCP tools are loaded only when Claude needs them and five servers cost little context.

**Considered and skipped:**

- **Playwright MCP:** replaced by `playwright-cli` plus its skills (installed by `setup.sh`). Microsoft positions the CLI for coding agents because it keeps tool schemas and page snapshots out of the context window.
- **Chrome DevTools MCP:** add it (`claude mcp add chrome-devtools -- npx chrome-devtools-mcp@latest`) only if you hit a performance or network bug that next-devtools and playwright-cli can't explain.
- **GitHub MCP:** the `gh` CLI does everything you need here, with no token setup.

## Hooks (`.claude/settings.json` → `.claude/hooks/`)

| Event                                             | Script                | What it does                                                                                                                                                                                                             |
| ------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| SessionStart (every start, resume and compaction) | `session-context.mjs` | Tells Claude the time left until the deadline (`CLAUDE_DEADLINE`), the git state, and the tail of `PROGRESS.md`. After compaction it tells Claude to re-read the plan.                                                   |
| PreToolUse on Edit/Write                          | `guard-files.mjs`     | Blocks edits to `.env*` (except `.env.example`), lockfiles and `.git/`. Blocks hard-coded `sk-ant-` keys, `NEXT_PUBLIC_` server secrets, and `'use client'` files that import the Anthropic SDK or a service-role key.   |
| PostToolUse on Edit/Write                         | `format-file.mjs`     | Runs your project's Prettier and `eslint --fix` on the edited file and gives any remaining lint errors back to Claude. It never downloads tools, so it stays fast.                                                       |
| PostToolUse (runs in the background)              | `eval-watch.mjs`      | When rules, prompts, fixtures or the eval harness change, it waits 20 seconds after the last edit, runs `npm run eval` with `EVAL_FAST=1`, and **wakes Claude only if the eval regressed**. `EVAL_HOOK=off` disables it. |
| Stop                                              | `quality-gate.mjs`    | If TypeScript files changed, runs `tsc --noEmit` and makes Claude fix type errors before handing the turn back. It skips itself when already continuing from a stop hook, so it can't loop.                              |
| Notification                                      | `notify.mjs`          | Sends a desktop alert (macOS or Linux, or an OSC 777 terminal notification) when Claude is waiting on you, so you can step away.                                                                                         |

Each hook does nothing until the project has what it needs (a `tsconfig.json`, local Prettier or ESLint, an `eval` script). You can install the kit before scaffolding the app.

Also: the security-guidance plugin adds its own hooks (see below). The built-in `/goal` command is a quick, session-only "keep going until X is true" Stop condition, e.g. `/goal all fixtures pass and the build succeeds`.

## Skills

**Project skills (in this kit):**

- **compliance-rules** loads automatically when Claude touches `src/lib/prescreen/**`, prompts, fixtures or the eval. It holds the rulebook (Reg Z trigger terms, intro-rate and deferred-interest rules, UDAAP phrases, FCRA prescreen, Reg B, mortgage NMLS and Equal Housing, FTC affiliate disclosure, CAN-SPAM and TCPA), each with a severity, a fix and a citation. It also has the fictional product sheet and the shared `Rule` / `Flag` / `Fixture` types, so the rules engine, the LLM prompt, the UI and the eval all speak the same schema.
- **eval-prescreen** scaffolds and runs the precision, recall and critical-miss eval, with a `EVAL_FAST=1` mode and a baseline gate. Your README numbers come from it.
- **/demo-check `[url]`** walks the exact golden path an evaluator will click (submit → flags → review → resubmit with diff → approve → metrics) and reports breakage with screenshots.
- **/ship `[msg]`** runs preflight, commits, pushes, waits for the Vercel deploy, smoke-tests the live URL and updates the README.

**Plugins (official marketplace unless noted):**

| Plugin                           | Why                                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `frontend-design`                | Steers the UI away from generic AI-template looks. Reviewers judge the demo in minutes.                                                                                                                                                        |
| `claude-api` (anthropics/skills) | Current Anthropic SDK guidance (models, tool use and structured output, prompt caching, evals) for the pre-screen code.                                                                                                                        |
| `typescript-lsp`                 | Go-to-definition, references and type errors as Claude edits.                                                                                                                                                                                  |
| `security-guidance`              | Warns on dangerous patterns as Claude edits, reviews the diff when a turn ends, and reviews each commit, which suits a fintech app handling API keys. It runs on Opus by default; set `SECURITY_REVIEW_MODEL` to a Sonnet model to save usage. |
| `pr-review-toolkit`              | One deep review pass before you submit (silent failures, type design, tests, simplification).                                                                                                                                                  |
| `commit-commands`                | `/commit` and friends for fast, clean history.                                                                                                                                                                                                 |

**Vendor skills (copied into `.claude/skills/` by `setup.sh`):** `vercel-react-best-practices`, `web-design-guidelines` (UI and accessibility audit), `supabase`, and `supabase-postgres-best-practices` (RLS, indexes, schema).

**From [awesome-claude-skills](https://github.com/ComposioHQ/awesome-claude-skills)** (copied into `.claude/skills/`, MIT licensed, from obra/superpowers):

- **systematic-debugging:** four phases (find the root cause, compare with working code, test one hypothesis at a time, then fix) and a rule to stop after three failed fixes and question the design. It's the best defense against burning hours on guess-and-check at 2 a.m. Adapted: the reference to the separate TDD skill now points to adding an eval fixture; the TypeScript example is renamed `.ts.txt` so your `tsc` and type-check hook don't compile it.
- **verification-before-completion:** "evidence before claims". Claude must run the command (tests, build, eval) and read the output before saying anything is done or fixed. It complements the type-check hook, which only covers types.
- The PICT skill's idea (pairwise test design) is folded into **eval-prescreen** as a fixture-coverage rule, without its missing helper script.

Reviewed in that list and skipped: _webapp-testing_ and _Playwright Browser Automation_ (duplicate playwright-cli), _prompt-engineering_ (GPL-3.0, generic; `claude-api` covers this), _competitive-ads-extractor_ (scrapes ad libraries for real brands' copy, which doesn't belong in fixtures for a fictional lender), _pypict_ (references a helper script that isn't in the repo), _test-fixing_ and _review-implementing_ (little to add at this size), _changelog-generator_, _software-architecture_ and _great_cto_ (too heavy or generic), and the Composio app automations (they need a Composio account and duplicate the official Vercel, Supabase and GitHub tools).

**Considered and skipped for a 24-hour build:**

- **Superpowers:** an excellent methodology (brainstorm → plan → strict TDD → subagent review), but its enforced test-first loop is slower than this deadline allows. Built-in plan mode plus `/goal` gets most of the value.
- **Vercel plugin:** 26 skills plus a SessionStart hook, with telemetry on by default. The Vercel MCP plus the React skill cover this project with less context.
- **Supabase plugin:** it bundles an _unscoped_ MCP connection. The skills are installed separately here and the MCP is project-scoped instead.
- **hookify and claude-code-setup:** worth a look if you want them. `/hookify` turns a correction ("stop using `any`") into a rule mid-session, and claude-code-setup audits the repo and suggests automations once it's scaffolded.

## Tips for using it

- Start every feature in plan mode (Shift+Tab). Keep `PROGRESS.md` current; the SessionStart hook feeds it back after compaction.
- Ask Claude to "use the compliance-rules skill" the first time you build the pre-screen. After that it loads automatically on those paths.
- Run `/demo-check` after each milestone and `/ship` whenever the demo path works end to end, so a deployable version always exists.

_The rulebook is a demo built from public federal sources, not legal advice. Say so in the app and README._
