// SessionStart (startup, resume, clear, compact): gives Claude the clock, git state and
// the running progress log, so a fresh or compacted session knows where things stand.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_DIR, readInput, run } from "./_lib.mjs";

const input = await readInput();
const lines = [];

const deadline = process.env.CLAUDE_DEADLINE ? new Date(process.env.CLAUDE_DEADLINE) : null;
if (deadline && !Number.isNaN(deadline.getTime())) {
  const hrs = (deadline.getTime() - Date.now()) / 36e5;
  const label =
    hrs > 0 ? `${hrs.toFixed(1)} hours left` : `deadline passed ${(-hrs).toFixed(1)} hours ago`;
  lines.push(
    `Take-home deadline: ${deadline.toISOString()} (${label}). Favor shipping a working, deployed slice over breadth.`,
  );
}

const branch = run("git", ["rev-parse", "--abbrev-ref", "HEAD"], { timeout: 5000 });
if (branch.code === 0) {
  const status = run("git", ["status", "--porcelain"], { timeout: 5000 });
  const changed = status.out ? status.out.split("\n").length : 0;
  const log = run("git", ["log", "--oneline", "-5"], { timeout: 5000 });
  lines.push(`Git: on ${branch.out}, ${changed} uncommitted file(s).`);
  if (log.code === 0 && log.out) lines.push(`Recent commits:\n${log.out}`);
}

const progress = join(PROJECT_DIR, "PROGRESS.md");
if (existsSync(progress)) {
  const text = readFileSync(progress, "utf8");
  lines.push(`PROGRESS.md (keep it updated as you finish milestones):\n${text.slice(-3000)}`);
} else {
  lines.push(
    "No PROGRESS.md yet. Create one with Done / In progress / Next / Decisions sections and update it at each milestone.",
  );
}

if (input.source === "compact") {
  lines.push("Context was just compacted: re-read PROGRESS.md and the plan before continuing.");
}

process.stdout.write(lines.join("\n\n"));
