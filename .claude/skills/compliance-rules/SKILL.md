---
name: compliance-rules
description: ClearPath Financial marketing-compliance rulebook (Reg Z trigger terms, UDAAP red flags, FCRA prescreen, Reg B, mortgage, affiliate/FTC, CAN-SPAM/TCPA), the fictional product terms, and the rule/flag/fixture schemas. Load before writing or changing the pre-screen rules engine, the LLM pre-screen prompt, rule IDs, severities, suggested fixes, seed ads or eval fixtures.
when_to_use: Editing src/lib/prescreen or rules, the pre-screen prompt, fixtures/, eval/, seed data, or anything that names a rule ID like REGZ-CE-TRIGGER.
paths:
  - "src/lib/prescreen/**"
  - "src/lib/rules/**"
  - "src/prompts/**"
  - "prompts/**"
  - "fixtures/**"
  - "eval/**"
  - "supabase/seed*"
---

# ClearPath compliance rulebook

ClearPath Financial is fictional. It offers personal loans, a credit card and mortgage prequalification, and it markets through its own channels and through affiliates. This skill is the single source of truth for what the pre-screen checks, so the rules engine, the LLM prompt, the seed ads and the eval fixtures all use the same rule IDs and wording.

## Non-negotiables

1. **The AI flags. A human decides.** Nothing is auto-approved. The pre-screen can raise a risk score and route an ad, but approval, rejection and "approve with changes" are always a reviewer's action, recorded in the audit log.
2. **Every flag points at text.** A flag carries the exact quoted span (with character offsets when the engine knows them), the rule ID, a severity, a plain-English explanation, and a suggested fix. No flag without a quote.
3. **Two layers, one schema.** Deterministic checks (regex and keyword) run first and are cheap and explainable. The Claude pass adds judgment, such as context, implied claims and missing disclosures that depend on meaning. Both emit the same `Flag` shape and are deduplicated by `(ruleId, span)`.
4. **Not legal advice.** The rulebook is a reasonable demo built from public federal sources. The UI and README say so, and rules are data that the compliance team can edit.

## How to use the references

- `reference/rules.md` lists every rule ID with its trigger, its required elements, its severity, a suggested fix and the citation. Read it before adding or changing a rule, and keep IDs stable.
- `reference/products.md` gives ClearPath's fictional product terms. The "terms actually available" checks compare advertised numbers against this sheet.
- `reference/schemas.md` says where the code-level source of truth lives (`src/lib/prescreen/*`, the migration) and documents the risk-factor routing and eval metrics.

## When writing the LLM pre-screen prompt

- Pass the ad text, its metadata (product, channel, affiliate or in-house) and the relevant rules from `reference/rules.md` (filter by product and channel to keep the prompt small).
- Ask for structured output that matches `Flag[]` in `reference/schemas.md` (use tool use or a JSON schema; the `claude-api` skill covers the SDK). Require `quote` to be copied verbatim from the ad, then verify server-side that each quote appears in the text and drop any that don't.
- Tell the model to flag only what the rules cover and to return an empty list for a clean ad. False alarms cost reviewer time, which is the very throughput we're trying to win back.
- Keep `temperature` low and the rules list deterministic in order, so the eval is reproducible.

## When adding seed ads or fixtures

Every fixture lists the rule IDs it **must** trigger and, for clean ads, an empty list. Mix product × channel × in-house or affiliate, and keep at least a quarter of fixtures clean so precision is measured, not just recall. Run `npm run fixtures:check -- --write` after any change; it validates rule IDs, scope and quotes and regenerates `fixtures/COVERAGE.md`. Write ads the way real marketers write: plausible, not cartoonishly bad. After adding fixtures, run the `eval-prescreen` skill.
