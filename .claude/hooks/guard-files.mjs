// PreToolUse (Edit|Write|MultiEdit): blocks edits to secrets, lockfiles and .git, and blocks
// changes that would leak server secrets into the browser bundle.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT_DIR, readInput, relPath } from "./_lib.mjs";

const input = await readInput();
const ti = input.tool_input || {};
const rel = relPath(ti.file_path);
if (!rel) process.exit(0);

const deny = (reason) => {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
};

const base = rel.split("/").pop();
if (/^\.env(\..+)?$/.test(base) && base !== ".env.example") {
  deny(
    `${rel} holds secrets and is off-limits. Put placeholder names in .env.example and ask the user to set real values.`,
  );
}
if (/^(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|bun\.lockb?)$/.test(base)) {
  deny(
    `${rel} is generated. Change dependencies with the package manager (npm install …) instead of editing the lockfile.`,
  );
}
if (rel === ".git" || rel.startsWith(".git/")) deny("Files inside .git are off-limits.");

const newText = [
  ti.content,
  ti.new_string,
  ...(Array.isArray(ti.edits) ? ti.edits.map((e) => e?.new_string) : []),
]
  .filter((s) => typeof s === "string")
  .join("\n");

if (/sk-ant-[A-Za-z0-9_-]{16,}/.test(newText)) {
  deny(
    "That edit contains what looks like a real Anthropic API key. Read it from process.env.ANTHROPIC_API_KEY on the server instead.",
  );
}
if (/NEXT_PUBLIC_[A-Z0-9_]*(ANTHROPIC|SERVICE_ROLE|SECRET|PRIVATE)/.test(newText)) {
  deny(
    "NEXT_PUBLIC_ variables are shipped to the browser. Never expose the Anthropic key or Supabase service-role key that way; keep them server-only.",
  );
}

if (/\.(m|c)?(t|j)sx?$/.test(base)) {
  const abs = join(PROJECT_DIR, rel);
  const existing = existsSync(abs) ? readFileSync(abs, "utf8") : "";
  const combined = `${existing}\n${newText}`;
  const isClient =
    /^\s*(['"])use client\1/m.test(ti.content ?? existing) ||
    /^\s*(['"])use client\1/m.test(newText);
  const touchesSecrets = /@anthropic-ai\/sdk|ANTHROPIC_API_KEY|SUPABASE_SERVICE_ROLE/.test(
    combined,
  );
  if (isClient && touchesSecrets) {
    deny(
      `${rel} is a client component ('use client') and would pull in the Anthropic SDK or a server secret. Move that call to a server action, route handler or a module marked 'server-only'.`,
    );
  }
}

process.exit(0);
