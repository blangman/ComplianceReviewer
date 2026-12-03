// Shared helpers for the project's Claude Code hooks.
import { existsSync, readFileSync } from "node:fs";
import { join, relative, isAbsolute } from "node:path";
import { spawnSync } from "node:child_process";

export const PROJECT_DIR = process.env.CLAUDE_PROJECT_DIR || process.cwd();

export async function readInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function relPath(p) {
  if (!p) return "";
  const abs = isAbsolute(p) ? p : join(PROJECT_DIR, p);
  return relative(PROJECT_DIR, abs).split("\\").join("/");
}

export function localBin(name) {
  const bin = join(
    PROJECT_DIR,
    "node_modules",
    ".bin",
    process.platform === "win32" ? `${name}.cmd` : name,
  );
  return existsSync(bin) ? bin : null;
}

export function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, {
    cwd: PROJECT_DIR,
    encoding: "utf8",
    timeout: opts.timeout ?? 60_000,
    env: { ...process.env, ...(opts.env || {}) },
    shell: process.platform === "win32",
  });
  return {
    code: r.status ?? 1,
    out: `${r.stdout || ""}${r.stderr || ""}`.trim(),
    timedOut: r.error?.code === "ETIMEDOUT",
  };
}

export function packageScripts() {
  try {
    return JSON.parse(readFileSync(join(PROJECT_DIR, "package.json"), "utf8")).scripts || {};
  } catch {
    return null;
  }
}

export function tail(text, lines = 40, maxChars = 4000) {
  const t = text.split("\n").slice(0, lines).join("\n");
  return t.length > maxChars ? `${t.slice(0, maxChars)}\n…(truncated)` : t;
}
