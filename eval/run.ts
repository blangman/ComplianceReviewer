// Pre-screen eval: precision, recall, critical misses and clean-ad false alarms against the
// labeled fixtures (metric definitions: .claude/skills/compliance-rules/reference/schemas.md).
//   npm run eval                    rules engine (the Claude layer is added in Step 4)
//   EVAL_FAST=1 npm run eval        rules engine only, no API calls
//   npm run eval -- REGZ-CE-TRIGGER only fixtures that expect or get this rule
// Development set (fixtures/ads) is what we tune against; the holdout set (fixtures/holdout)
// is reported separately and never tuned against. Writes eval/results/latest.json and
// compares with eval/baseline.json if present.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runRules, RULES_VERSION } from "../src/lib/prescreen/deterministic";
import { RULE_BY_ID } from "../src/lib/prescreen/rule-catalog";
import { RULE_TEXT } from "../src/lib/prescreen/rule-text";
import type { Fixture } from "../src/lib/prescreen/types";

const ROOT = process.cwd();
const filter = process.argv[2];
const mode = "rules-only"; // Step 4 adds "rules+claude" when EVAL_FAST isn't set

function load(dir: string): Fixture[] {
  return readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(ROOT, dir, f), "utf8")) as Fixture);
}

interface RuleTally {
  tp: number;
  fp: number;
  fn: number;
}

function score(fixtures: Fixture[]) {
  const perRule = new Map<string, RuleTally>();
  const tally = (id: string) => {
    if (!perRule.has(id)) perRule.set(id, { tp: 0, fp: 0, fn: 0 });
    return perRule.get(id)!;
  };
  const criticalMisses: { fixture: string; ruleId: string; layer: string }[] = [];
  const falseAlarms: { fixture: string; ruleId: string }[] = [];
  let clean = 0;
  let cleanWithFlags = 0;
  const details: { id: string; expected: string[]; got: string[] }[] = [];

  for (const fx of fixtures) {
    const got = [...new Set(runRules(fx).map((f) => f.ruleId))];
    const expected = [...new Set(fx.expected.map((e) => e.ruleId))];
    if (filter && !got.includes(filter) && !expected.includes(filter)) continue;
    details.push({ id: fx.id, expected, got });
    if (!expected.length) {
      clean++;
      if (got.length) cleanWithFlags++;
    }
    for (const id of expected) {
      if (got.includes(id)) tally(id).tp++;
      else {
        tally(id).fn++;
        if (RULE_BY_ID.get(id)?.severity === "high") {
          criticalMisses.push({ fixture: fx.id, ruleId: id, layer: RULE_TEXT[id]?.layer ?? "?" });
        }
      }
    }
    for (const id of got.filter((g) => !expected.includes(g))) {
      tally(id).fp++;
      falseAlarms.push({ fixture: fx.id, ruleId: id });
    }
  }

  const sum = (k: keyof RuleTally) => [...perRule.values()].reduce((a, t) => a + t[k], 0);
  const tp = sum("tp");
  const fp = sum("fp");
  const fn = sum("fn");
  return {
    fixtures: details.length,
    precision: tp + fp ? tp / (tp + fp) : 1,
    recall: tp + fn ? tp / (tp + fn) : 1,
    // Expected high-severity rules not flagged. Rules marked "llm" need the Claude layer.
    criticalMisses,
    criticalMissesRulesEngine: criticalMisses.filter((m) => m.layer !== "llm").length,
    cleanFalseAlarmRate: clean ? cleanWithFlags / clean : 0,
    clean,
    falseAlarms,
    perRule: Object.fromEntries(
      [...perRule.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([id, t]) => [
          id,
          {
            ...t,
            layer: RULE_TEXT[id]?.layer,
            precision: t.tp + t.fp ? t.tp / (t.tp + t.fp) : null,
            recall: t.tp + t.fn ? t.tp / (t.tp + t.fn) : null,
          },
        ]),
    ),
    details,
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

function print(label: string, r: ReturnType<typeof score>) {
  console.log(`\n${label}: ${r.fixtures} ads (${r.clean} clean)`);
  console.log(
    `  precision ${pct(r.precision)} · recall ${pct(r.recall)} · critical misses ${r.criticalMisses.length} (${r.criticalMissesRulesEngine} on rules the engine checks) · clean-ad false alarms ${pct(r.cleanFalseAlarmRate)}`,
  );
  const worst = Object.entries(r.perRule)
    .filter(([, t]) => t.fn || t.fp)
    .sort(([, a], [, b]) => b.fn + b.fp - (a.fn + a.fp))
    .slice(0, 6);
  for (const [id, t] of worst) {
    console.log(`  ${id.padEnd(26)} [${t.layer}] missed ${t.fn} · false alarms ${t.fp}`);
  }
  for (const m of r.criticalMisses) {
    console.log(
      `  critical miss: ${m.fixture} ${m.ruleId}${m.layer === "llm" ? " (Claude layer)" : ""}`,
    );
  }
  for (const f of r.falseAlarms) console.log(`  false alarm: ${f.fixture} ${f.ruleId}`);
}

const dev = score(load("fixtures/ads"));
const holdout = score(load("fixtures/holdout"));
print(`Development (${mode})`, dev);
print(`Holdout (${mode}, report only, never tuned against)`, holdout);

const result = {
  mode,
  rulesVersion: RULES_VERSION,
  ranAt: new Date().toISOString(),
  development: dev,
  holdout,
};
mkdirSync(join(ROOT, "eval/results"), { recursive: true });
if (!filter)
  writeFileSync(join(ROOT, "eval/results/latest.json"), JSON.stringify(result, null, 2) + "\n");

// Gate (development set only): no critical miss on a rule the engine is responsible for, and
// no drop of more than 3 points against the baseline.
let fail = dev.criticalMissesRulesEngine > 0;
const basePath = join(ROOT, "eval/baseline.json");
if (!filter && existsSync(basePath)) {
  const base = JSON.parse(readFileSync(basePath, "utf8"));
  if (base.mode === mode) {
    const b = base.development;
    const drop = (now: number, was: number) => now < was - 0.03;
    if (drop(dev.recall, b.recall) || drop(dev.precision, b.precision)) {
      console.log(
        `\nRegression vs baseline: precision ${pct(b.precision)} → ${pct(dev.precision)}, recall ${pct(b.recall)} → ${pct(dev.recall)}`,
      );
      fail = true;
    }
  }
}
console.log(fail ? "\nGATE: FAIL" : "\nGATE: pass");
process.exit(fail ? 1 : 0);
