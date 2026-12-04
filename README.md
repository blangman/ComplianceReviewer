# ClearPath Review

[![CI](https://github.com/blangman/ComplianceReviewer/actions/workflows/ci.yml/badge.svg)](https://github.com/blangman/ComplianceReviewer/actions/workflows/ci.yml)

**Live demo:** https://clearpath-review-mu.vercel.app

Before a lender can run an ad, its compliance team has to check it against advertising law: no "guaranteed approval", rates stated as an APR, the right disclosures, and so on. At ClearPath Financial (a fictional lender), that review happens in Excel and email, and ads wait days for an answer.

**ClearPath Review is a tool for that review team.** Software reads every ad first and points out likely problems, so reviewers spend their time deciding instead of searching. **A person still approves every ad.**

## How it works

```
 Marketer submits an ad
          │
          ▼
 1. Automatic check ── rules engine (fixed patterns) + Claude (reworded or implied claims)
          │            Each problem is a "flag": the exact words, the rule broken, a suggested fix
          ▼
 2. Sorted by risk ─── Fast lane:  low risk, quick review
          │            Standard:   normal review
          │            Senior:     anything serious goes to a senior reviewer
          ▼
 3. A reviewer decides ─ accept or dismiss each flag, then approve, request changes or reject
          │
          ▼
 4. Everything is logged ─ who did what and when, in a log that can't be edited
```

If the reviewer asks for changes, the marketer edits the ad and resubmits it. The new version is checked again, and the reviewer sees exactly which words changed.

Also included: submitting up to 25 ads at once (typed or from a CSV file), a deadline for each ad based on its launch date, a CSV export of the review queue for teams used to Excel, and a metrics page.

## Try it

Sign in with any of these accounts. All are fictional, and the password for every one is `clearpath-demo`.

| Account                        | Role            | Use it to                                  |
| ------------------------------ | --------------- | ------------------------------------------ |
| maya.chen@clearpath.example    | Marketer        | Submit ads, fix and resubmit them          |
| leo.park@clearpath.example     | Marketer        | Submit ads from affiliate partners         |
| jordan.ellis@clearpath.example | Reviewer        | Review ads in the queue                    |
| priya.raman@clearpath.example  | Senior reviewer | Review high-risk ads, spot-check approvals |
| sam.ortiz@clearpath.example    | Admin           | Manage people and roles, see all ads       |

Use a private window (or sign out) to switch accounts.

**A five-minute walkthrough:**

1. **Submit an ad as Maya.** Click **Submit an ad**, choose Personal loan, Display, In-house, and paste:
   `Guaranteed approval — personal loans at rates from 5.99%. No credit check, money in minutes!`
2. **See what the check found.** The problem words are highlighted. Each flag explains the rule and suggests a fix. Because some flags are serious, the ad goes to the senior queue (click **Why the senior queue** to see the score).
3. **Review it as Priya.** Click **Start review**. Accept or dismiss each flag (dismissing needs a reason), then choose **Request changes**. The tool won't let you approve an ad with unresolved problems.
4. **Fix it as Maya.** Edit the ad and resubmit. It's checked again.
5. **Approve it as Priya.** You'll see what changed since version 1. Approve it to get an approval code, and see the full history in the activity log.

## How well the automatic check works

We tested it on 43 fictional ads, each labeled by hand with the problems it should get flagged for. The numbers below come from 10 of those ads that were kept aside and never used to tune the checks, so they show how it does on ads it hasn't seen.

|                                         | Rules engine only | Rules engine + Claude |
| --------------------------------------- | ----------------- | --------------------- |
| Problems caught                         | 77%               | 85%                   |
| Flags that were real problems           | 100%              | 89%                   |
| Serious problems missed (out of 10 ads) | 3                 | 2                     |

- **Claude catches more** (reworded and implied claims that fixed patterns miss), at the cost of a few false alarms.
- **It still misses things.** For example, "not your parents' lender" (targeting by age) wasn't flagged. That's why a person decides every ad.
- **Cost and speed:** about $0.0004 and under 2 seconds per ad, using the `claude-haiku-5-5` model.
- On the other 33 ads, which were used for tuning, it caught 99% of problems and missed nothing serious. Tuning flatters those numbers, so read the table above instead.
- 43 ads is enough to show the approach works, not to prove production quality. Run it yourself with `npm run eval`.

## How this saves time

Reviewers start from a marked-up ad instead of a blank read. Low-risk ads get a quick review, and senior reviewers only see risky ones. Resubmissions show just the changed words, and the queue is sorted by launch deadline.

The **Metrics** page tracks the numbers that matter: time to a decision, reviewer minutes per ad, rounds of changes, and how many ads are decided before their deadline. It shows them from use of this demo, next to an estimate of the Excel-and-email process for reference.

**We don't claim a before-and-after improvement.** That needs real reviewers working real volume.

## Safeguards

- **No ad is approved automatically.** Even low-risk ads need a reviewer's click.
- **Spot checks.** One in ten fast-lane approvals is re-checked by a senior reviewer who didn't approve it.
- **The AI can only add flags.** Claude can never remove a flag from the rules engine, and any flag that quotes words not actually in the ad is thrown out.
- **Ads can't instruct the AI.** Ad text is treated as content only. Text aimed at the reviewer or the AI ("already cleared by legal") is itself flagged and sent to a senior reviewer.
- **Rules are enforced by the database.** No one can review their own ad, junior reviewers can't decide high-risk ads, and the activity log can't be edited, even by the server.
- **Real sign-in.** Passwords are hashed, repeated wrong passwords lock the account, and secret keys never reach the browser.

## What's not built yet

This version checks **ad text only**. Next steps:

- Images, videos and landing pages
- Watching published ads for changes after approval
- A self-check so marketers can fix problems before submitting
- A library of pre-approved wording
- Editing rules in the app (the **Rules** page is read only for now)
- Notifications

## For developers

```bash
npm install
cp .env.example .env.local   # Anthropic key, Supabase URL, service-role key and database URL
npm run db:setup             # create tables and demo data
npm run seed:queue           # optional: fill the review queue with sample ads
npm run dev
```

Checks: `npm run typecheck && npm run lint && npm test` (CI runs these on every push, plus the rules-only eval and a fresh-database migration check). The pre-screen test runs with `npm run eval` (add `EVAL_FAST=1` to skip Claude). Database tests: `supabase/tests/README.md`.

Built with Next.js, Supabase (Postgres) and the Claude API, and built with Claude Code.

**More detail:** design decisions and the reasoning behind them in [`docs/DESIGN.md`](docs/DESIGN.md), industry research in [`docs/RESEARCH.md`](docs/RESEARCH.md), and the full rulebook in [`docs/rulebook/`](docs/rulebook/).

_ClearPath Financial, its partners and its staff are fictional. Nothing here is legal advice._
