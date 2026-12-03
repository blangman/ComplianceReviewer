// PostToolUse (Edit|Write|MultiEdit): formats the edited file with the project's own Prettier
// and ESLint (never downloads them), and hands any remaining lint errors back to Claude as context.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_DIR, localBin, readInput, relPath, run, tail } from "./_lib.mjs";

const input = await readInput();
const rel = relPath(input.tool_input?.file_path);
if (!rel || rel.startsWith("..") || rel.includes("node_modules/")) process.exit(0);
const abs = join(PROJECT_DIR, rel);
if (!existsSync(abs)) process.exit(0);

const prettier = localBin("prettier");
if (prettier && /\.(m|c)?(t|j)sx?$|\.(json|css|md|mdx|ya?ml)$/.test(rel)) {
  run(prettier, ["--write", "--ignore-unknown", abs], { timeout: 20_000 });
}

const eslint = localBin("eslint");
if (eslint && /\.(m|c)?(t|j)sx?$/.test(rel)) {
  const r = run(eslint, ["--fix", "--no-warn-ignored", abs], { timeout: 30_000 });
  if (r.code !== 0 && r.out && !r.timedOut) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PostToolUse",
          additionalContext: `ESLint still reports problems in ${rel} after auto-fix:\n${tail(r.out, 30, 2500)}`,
        },
      }),
    );
  }
}
process.exit(0);
