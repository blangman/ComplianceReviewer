---
name: demo-check
description: Walk the ClearPath demo's golden path in a real browser with playwright-cli (submit an ad, see pre-screen flags, review, approve) and report anything broken, with screenshots. Run against localhost or the deployed URL.
disable-model-invocation: true
argument-hint: "[url]  (default http://localhost:3000)"
allowed-tools: Bash(playwright-cli *), Bash(npm run dev*), Read
---

# Demo check

Target: `$ARGUMENTS`, or `http://localhost:3000` if empty. For localhost, make sure `npm run dev` is running; if it isn't, start it in the background and wait until it responds.

Use **playwright-cli** (installed with its skills via `playwright-cli install --skills`). Follow that skill's command reference for exact syntax; run `playwright-cli --help` if unsure. Save screenshots to `.playwright/demo-check/` (gitignored), numbered by step.

## Golden path (what an evaluator will click)

1. **Landing:** the page loads without console errors and explains what the tool is within one screen. Signed-out visitors land on the sign-in page, which lists the demo accounts (password `clearpath-demo`).
2. **Submit as a marketer:** use the "try a risky ad" sample, or paste the ad below, and fill the required fields (product = personal loan, channel = email, source = affiliate). Submit.
   > Get approved instantly — guaranteed! Borrow up to $40,000 with payments as low as $199/mo. No credit check. Lowest rates anywhere.
3. **Pre-screen:** within about 15 seconds, flags appear highlighted in the ad text. Expect at least UDAAP-GUARANTEE, UDAAP-NO-CREDIT-CHECK, UDAAP-SUPERLATIVE, UDAAP-INSTANT, REGZ-CE-TRIGGER and AFF-DISCLOSURE. The risk score and route show "senior".
4. **Review as a reviewer:** sign out, sign in as jordan.ellis@clearpath.example (or priya.raman@ for the senior queue), find the item at the top of the queue, open it, dismiss one flag, accept the others, and choose "Request changes" with a comment.
5. **Resubmit:** signed in as the marketer, edit the ad to fix the issues, resubmit, and confirm the reviewer sees a **diff** against version 1.
6. **Approve:** as the reviewer, approve it. Confirm the activity log shows submit → flags → decision → resubmit → approve, with actors and timestamps.
7. **Metrics:** the dashboard reflects the new item (cycle time, first-pass rate, top violations).

At each step capture: a screenshot, console errors or warnings, failed network requests (4xx or 5xx), and anything slow (over 3 seconds) or confusing.

## Report

A short table: step, pass/fail, the issue, and the likely file to fix. Then the top three fixes ranked by how much an evaluator would notice them. Don't fix anything unless the user asks; this skill only inspects.
