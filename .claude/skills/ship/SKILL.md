---
name: ship
description: Preflight (typecheck, lint, tests, eval, build), commit, push, confirm the Vercel deployment succeeded, smoke-test the live URL, and update the README. Run when a milestone is ready to deploy.
disable-model-invocation: true
argument-hint: "[commit message]"
---

# Ship

Stop at the first failing step, fix it (or report it if the fix isn't obvious), then rerun from that step.

1. **Preflight**, using whichever of these scripts exist in `package.json`:
   - `npm run typecheck` (or `npx tsc --noEmit`)
   - `npm run lint`
   - `npm test`
   - `npm run eval` (with live LLM calls; critical misses must be 0)
   - `npm run build`
2. **Secrets check:** `git diff --cached` and the working tree have no `.env*` files (except `.env.example`), no `sk-ant-` strings, and no `NEXT_PUBLIC_` variable holding a server secret.
3. **Commit:** stage the intended files, then commit with `$ARGUMENTS` if given; otherwise write a conventional commit message (`feat:`, `fix:` …) that summarizes the milestone. Add a `PROGRESS.md` entry under Done.
4. **Push** to the branch Vercel deploys from (usually `main`). The user will be asked to approve the push.
5. **Confirm the deploy:** with the Vercel MCP (or `vercel ls` / `vercel inspect`), find the deployment for this commit and wait until it's Ready. If the build failed, pull the build logs, fix, and go back to step 1.
6. **Smoke test:** load the production URL. The landing page renders, a sample ad gets pre-screened, and there are no console errors. For a full pass, suggest `/demo-check <production-url>`.
7. **README:** make sure the top of the README has the live URL, a one-line pitch, how to try it in 60 seconds, and the latest eval numbers.

Report: commit SHA, deployment URL and status, smoke-test result, and anything you skipped.
