// PostToolUse (async, rewakes Claude on exit 2): when pre-screen rules, prompts, fixtures or the
// eval harness change, re-runs `npm run eval` in the background and wakes Claude only on a regression.
// Debounced: a burst of edits triggers one run, 20s after the last edit.
// Contract for the project: `npm run eval` exits non-zero on a regression and honours EVAL_FAST=1
// (skip or cache LLM calls). Turn this hook off with EVAL_HOOK=off.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { PROJECT_DIR, packageScripts, readInput, relPath, run, tail } from "./_lib.mjs";

if (process.env.EVAL_HOOK === "off") process.exit(0);
const input = await readInput();
const rel = relPath(input.tool_input?.file_path);
const watched = /^(src\/)?(lib\/)?(prescreen|rules|prompts?)\/|^(fixtures|eval)\//;
if (!rel || !watched.test(rel)) process.exit(0);

const scripts = packageScripts();
if (!scripts?.eval) process.exit(0);

const dir = join(tmpdir(), "claude-eval-watch");
mkdirSync(dir, { recursive: true });
const stamp = join(dir, createHash("sha1").update(PROJECT_DIR).digest("hex").slice(0, 12));
const mine = `${Date.now()}-${process.pid}`;
writeFileSync(stamp, mine);
await new Promise((r) => setTimeout(r, 20_000));
if (readFileSync(stamp, "utf8") !== mine) process.exit(0); // a newer edit will run it

const r = run("npm", ["run", "-s", "eval"], { timeout: 300_000, env: { EVAL_FAST: "1", CI: "1" } });
if (r.code === 0) process.exit(0);
process.stderr.write(
  `npm run eval failed after editing ${rel}:\n${tail(r.out.split("\n").slice(-60).join("\n"), 60, 4000)}`,
);
process.exit(2);
