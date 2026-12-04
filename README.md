# ClearPath Review

**Live demo:** https://clearpath-review-mu.vercel.app · **Take-home for:** marketing-compliance throughput at ClearPath Financial (fictional)

ClearPath's compliance team reviews marketing in Excel and email, and it's holding up growth. ClearPath Review replaces that with:

- **Structured intake:** one ad or a batch of up to 25 (typed or CSV), with a launch date that sets the review deadline.
- **A two-layer pre-screen:** a rules engine, then Claude. Every flag quotes the exact words, or names what's missing, and cites the rule.
- **Risk-based routing:** each ad goes to the fast lane, standard or senior queue, with the score explained.
- **Review with a full record:** reviewers accept or dismiss each flag and decide, and every action goes into an activity log that can't be edited.

**The AI flags; reviewers decide.** No ad is approved without a person.

## Sign in

All accounts are fictional. The password for every demo account is `clearpath-demo`.

| Account                        | Role                  | What they do                       |
| ------------------------------ | --------------------- | ---------------------------------- |
| maya.chen@clearpath.example    | Marketer              | Submit ads, resubmit after changes |
| leo.park@clearpath.example     | Marketer (affiliates) | Submit affiliate copy              |
| jordan.ellis@clearpath.example | Reviewer              | Work the queue, decide             |
| priya.raman@clearpath.example  | Senior reviewer       | Senior queue, QA sample            |
| sam.ortiz@clearpath.example    | Admin                 | People and roles, all ads          |

To switch accounts, use a private window or sign out. You can also create your own account: it starts as a marketer, and Sam can change its role under **People**.

## A 60-second tour

1. **Submit (Maya).** Go to **Submit an ad**, choose Personal loan, Display, In-house, and paste:
   `Guaranteed approval — personal loans at rates from 5.99%. No credit check, money in minutes!`
2. **Pre-screen.** Open the submission. The exact words are highlighted, and each flag says which rule it breaks and suggests a fix. Here that's a guarantee, a rate below the product sheet and not stated as an APR, a credit-check claim and an instant-funding claim. Open **Why the senior queue** to see how the risk score adds up.
3. **Review (Priya).** High-severity flags force the senior queue. Start the review, then accept or dismiss each flag; a dismissal needs a reason. The page won't let you approve while flags are open or accepted. Request changes.
4. **Resubmit (Maya).** Fix the copy. The new version is pre-screened again and goes back to the queue.
5. **Measure.** **Metrics** compares the new workflow with the old one, and **QA sample** (Priya) shows the senior second look on fast-lane approvals.

## Throughput: before and after

|                                | Excel and email (baseline) | ClearPath Review (simulated) |
| ------------------------------ | -------------------------- | ---------------------------- |
| Time to decision               | 4.5 days                   | 1.5 days (median 1.0)        |
| Reviewer minutes per ad        | 38                         | 15.5                         |
| Review rounds per ad           | 2.4                        | 1.4                          |
| Approved on first pass         | 35%                        | 63%                          |
| Decided before launch deadline | 70%                        | 94%                          |
| Ads per reviewer-week          | ~39                        | ~97                          |

**Neither column is measured.**

- **Baseline:** the 4.5 days comes from an industry survey. The other baseline figures are stated assumptions (`src/lib/metrics/baseline.ts`).
- **ClearPath Review:** 8 weeks of simulated operation under conservative assumptions (`scripts/simulate-history.ts`).
- **Live activity:** the metrics page shows real demo activity separately from the simulation.

Where the time comes from:

- Reviewers start from flagged words instead of a blank read.
- Low-risk ads take the fast lane: still a human approval, with 1 in 10 re-checked by a senior reviewer.
- Senior time goes only where the risk is.
- The queue is ordered by launch deadline.

Details: [`docs/DESIGN.md`](docs/DESIGN.md) section 1.

## Pre-screen accuracy

Measured with `npm run eval` against 43 hand-labeled fictional ads. The Claude layer runs on `claude-haiku-5-5`; each ad runs 3 times, and the table shows the mean with the range across runs.

|                                               | Rules engine only | Rules engine + Claude         |
| --------------------------------------------- | ----------------- | ----------------------------- |
| **Development set** (33 ads, tuned against)   |                   |                               |
| Recall (expected issues flagged)              | 96%               | 99% (98–100%)                 |
| Precision (flags that were right)             | 100%              | 86% (84–87%)                  |
| Critical misses (high severity)               | 0                 | 0                             |
| Clean ads with any flag                       | 0%                | 5% (0–14%)                    |
| **Holdout set** (10 ads, never tuned against) |                   |                               |
| Recall                                        | 77%               | 85%                           |
| Precision                                     | 100%              | 89% (85–92%)                  |
| Critical misses                               | 3                 | 2                             |
| Cost and speed                                | free, instant     | ~$0.0004 per ad, median 1.7 s |

**Read the holdout rows, not the development rows:** the development set was used to tune both layers.

- **What Claude adds:** it catches reworded and implied claims the patterns can't (holdout recall 77% → 85%), at the cost of some false alarms.
- **What both layers still miss:** a reworded "no credit check" and an age-targeting phrase ("not your parents' lender") in the holdout set. Those misses are why every ad gets a human decision, and why auto-clearing ads stays on the roadmap, off by default.
- **Sample size:** 43 ads prove the approach, not production quality.

How the two layers work together: [`docs/DESIGN.md`](docs/DESIGN.md) section 9.

## Safeguards

- **No auto-approval.** Even fast-lane ads need a reviewer's click. Any high-severity flag forces the senior queue. If Claude didn't run, the ad can't take the fast lane.
- **QA sampling.** 1 in 10 fast-lane approvals goes to a senior reviewer who didn't approve it. Defects feed the escape rate on Metrics.
- **Claude can't overrule the rules engine.** It can add flags but never remove them.
- **Quotes are verified.** The database drops any quote that isn't word-for-word in the ad.
- **Ad text is untrusted.** It's fenced off from the instructions sent to Claude. Text aimed at a reviewer or an AI ("already cleared by legal") is itself flagged and sent to the senior queue.
- **Every write is checked in Postgres.** Each write goes through a database function that enforces the role, separation of duties (no reviewing your own ad, no QA of your own approval) and state checks, and logs an audit event in the same transaction. The activity log is append-only, even for the server.
- **Sign-in is real.** Passwords are bcrypt-hashed in Postgres, sessions are stored hashed, and repeated failures lock the account. API keys stay server-side; the browser never talks to the database.

## What's not built yet

This build reviews **ad text only**. Not built yet:

- Images, video and landing pages
- Monitoring ads after they're published
- A self-check for marketers before they submit
- A library of approved claims
- A diff between ad versions and an evidence-pack export
- Editing rules in the app, with approval and an automatic eval run (the **Rules** page is read only)
- Auto-clear with sampled QA (designed in DESIGN.md section 2, off by default)

Details: [`docs/DESIGN.md`](docs/DESIGN.md) section 10.

## Grounded in how the industry does it

Industry tools share a few patterns: a workflow system of record with AI layered on top, keyword rules combined with a model, effort spent by risk (FINRA's 2026 proposal), and evidence of review as part of the product. ClearPath Review follows the same patterns. Sources and what we took from each: [`docs/RESEARCH.md`](docs/RESEARCH.md).

## Running locally

```bash
npm install
cp .env.example .env.local        # Anthropic key, Supabase URL + service-role key, SUPABASE_DB_URL
npm run db:setup                  # applies supabase/migrations and seed.sql (-- --with-history for the simulation)
npm run db:check                  # confirms env and tables
npm run seed:queue                # optional: a demo queue from the fixture ads
npm run dev
```

`bash scripts/claude-setup.sh` installs the Claude Code tooling used to build this. You don't need it to run the app.

## Checks

```bash
npm run typecheck && npm run lint && npm test
npm run fixtures:check            # validates the 43 labeled test ads (33 development + 10 holdout)
EVAL_FAST=1 npm run eval          # pre-screen eval, rules engine only (no API calls)
npm run eval                      # with Claude: 3 runs per ad, cached; ~$0.05 per fresh run on Haiku
# database guardrail tests (throwaway local Postgres): see supabase/tests/README.md
```

## How it was built

- Design decisions, safeguards, limits and roadmap: [`docs/DESIGN.md`](docs/DESIGN.md)
- Industry research: [`docs/RESEARCH.md`](docs/RESEARCH.md)
- Build plan and status: [`PLAN.md`](PLAN.md), [`PROGRESS.md`](PROGRESS.md)
- Built with Claude Code. The project's MCP servers, hooks and skills are in `.claude/` and `.mcp.json` ([`docs/CLAUDE_KIT.md`](docs/CLAUDE_KIT.md)).

_ClearPath Financial, its partners and staff are fictional. Nothing here is legal advice._
