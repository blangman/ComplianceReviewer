#!/usr/bin/env bash
# One-time local setup: shadcn/ui, Claude Code tooling (playwright-cli, plugins, vendor skills).
# Run from the repo root after `npm install`:  bash scripts/claude-setup.sh
# Each step is independent: a failure is reported and the script moves on.
set -u

ok=0; failed=()
step() {
  local name="$1"; shift
  echo -e "\n▶ $name"
  if "$@"; then ok=$((ok+1)); else failed+=("$name"); echo "  ✗ failed (continuing)"; fi
}

command -v node >/dev/null || { echo "Node.js 20+ is required."; exit 1; }
command -v claude >/dev/null || { echo "Claude Code CLI is required: npm install -g @anthropic-ai/claude-code"; exit 1; }

# shadcn/ui (its registry isn't reachable from the cloud workspace that scaffolded this repo)
if [ ! -f components.json ]; then
  step "shadcn init" npx -y shadcn@latest init -d -y
  step "shadcn base components" npx -y shadcn@latest add -y button card badge table tabs textarea input label select dialog separator tooltip dropdown-menu sonner skeleton scroll-area
fi

# Browser automation for Claude (token-efficient CLI + skills, instead of the Playwright MCP)
step "Install playwright-cli" npm install -g @playwright/cli@latest
step "Install Chromium for Playwright" npx -y playwright install chromium
step "Install playwright-cli skills into this project" playwright-cli install --skills

# Language server used by the typescript-lsp plugin
step "Install TypeScript language server" npm install -g typescript-language-server typescript

# Plugins (also listed in .claude/settings.json enabledPlugins, so teammates get prompted)
step "Add Anthropic skills marketplace" claude plugin marketplace add anthropics/skills
for p in frontend-design typescript-lsp security-guidance pr-review-toolkit commit-commands; do
  step "Plugin: $p" claude plugin install "$p@claude-plugins-official"
done
step "Plugin: claude-api" claude plugin install claude-api@anthropic-agent-skills

# Vendor skills, copied into .claude/skills (skills only: the MCP servers are scoped in .mcp.json)
step "Skill: vercel-react-best-practices" npx -y skills add vercel-labs/agent-skills --skill vercel-react-best-practices --agent claude-code
step "Skill: web-design-guidelines" npx -y skills add vercel-labs/agent-skills --skill web-design-guidelines --agent claude-code
step "Skill: supabase" npx -y skills add supabase/agent-skills --skill supabase --agent claude-code
step "Skill: supabase-postgres-best-practices" npx -y skills add supabase/agent-skills --skill supabase-postgres-best-practices --agent claude-code

chmod +x .claude/hooks/*.mjs 2>/dev/null
grep -qxF '.playwright/' .gitignore 2>/dev/null || echo '.playwright/' >> .gitignore
grep -qxF 'eval/.cache/' .gitignore 2>/dev/null || echo 'eval/.cache/' >> .gitignore

echo -e "\n────────────────────────────────────────"
echo "Done: $ok step(s) succeeded."
[ ${#failed[@]} -gt 0 ] && printf '  Failed: %s\n' "${failed[@]}"
cat <<'EOF'

Next:
  0. cp .env.example .env.local and fill in your keys (Claude is blocked from editing .env files).
  1. export SUPABASE_PROJECT_REF=<your project ref>   (Supabase dashboard → Project Settings → General)
     Add it to your shell profile so the Supabase MCP entry in .mcp.json resolves.
  2. Start `claude` in the project root, approve the project MCP servers, then run /mcp
     and choose Authenticate for supabase and vercel (both use OAuth in the browser).
  3. Run /plugin to confirm the plugins are enabled, and /hooks to see the five project hooks.
  4. Optional: `npx ctx7 setup --claude` for a Context7 API key (higher rate limits; needs Node 22.13+).
EOF
