// Stop: before Claude hands the turn back, type-check the project if TypeScript files changed.
// Blocks (exit 2) with the first errors so Claude fixes them; skips when already continuing
// from a stop hook, so it can never loop.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_DIR, localBin, readInput, run, tail } from "./_lib.mjs";

const input = await readInput();
if (input.stop_hook_active) process.exit(0);
if (!existsSync(join(PROJECT_DIR, "tsconfig.json"))) process.exit(0);

const inGit = run("git", ["rev-parse", "--is-inside-work-tree"], { timeout: 5000 }).code === 0;
if (inGit) {
  const diff = run("git", ["diff", "--name-only", "HEAD"], { timeout: 5000 });
  const untracked = run("git", ["ls-files", "--others", "--exclude-standard"], { timeout: 5000 });
  const changed = `${diff.out}\n${untracked.out}`
    .split("\n")
    .filter((f) => /\.(m|c)?tsx?$/.test(f));
  if (changed.length === 0) process.exit(0);
}

const tsc = localBin("tsc");
if (!tsc) process.exit(0);
const r = run(tsc, ["--noEmit", "-p", "tsconfig.json", "--pretty", "false"], { timeout: 150_000 });
if (r.code === 0 || r.timedOut) process.exit(0);

const errors = r.out.split("\n").filter((l) => /error TS\d+/.test(l));
process.stderr.write(
  `Type check failed (${errors.length} error(s)). Fix these before finishing:\n${tail(errors.join("\n") || r.out, 25, 3500)}`,
);
process.exit(2);
