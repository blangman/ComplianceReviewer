// Pre-screen eval: precision, recall, critical misses and clean-ad false alarms against the
// labeled fixtures (metric definitions: .claude/skills/compliance-rules/reference/schemas.md).
//   npm run eval                    rules engine + Claude, EVAL_REPEATS runs per ad (default 3)
//   EVAL_FAST=1 npm run eval        rules engine only, no API calls
//   npm run eval -- REGZ-CE-TRIGGER only fixtures that expect or get this rule
//   PRESCREEN_MODEL=… npm run eval  another model (compare before switching)
// Claude responses are cached in eval/.cache by (prompt, ad, model, repeat), so re-running
// costs nothing; delete the folder to re-sample. Development set (fixtures/ads) is what we tune
// against; the holdout set (fixtures/holdout) is reported separately and never tuned against.
// Writes eval/results/latest.json and compares with eval/baseline.json of the same mode.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { RULES_VERSION } from "../src/lib/prescreen/deterministic";
import {
  DEFAULT_MODEL,
  PROMPT_VERSION,
  runClaude,
  systemPrompt,
  userMessage,
  type LlmResult,
} from "../src/lib/prescreen/llm";
import { prescreen, prescreenWithClaude } from "../src/lib/prescreen/prescreen";
import { RULE_BY_ID } from "../src/lib/prescreen/rule-catalog";
import { RULE_TEXT } from "../src/lib/prescreen/rule-text";
import type { AdInput } from "../src/lib/prescreen/deterministic";
import type { Fixture, Flag } from "../src/lib/prescreen/types";

const ROOT = process.cwd();
const filter = process.argv[2];
const fast = process.env.EVAL_FAST === "1";
const model = process.env.PRESCREEN_MODEL ?? DEFAULT_MODEL;
const repeats = fast ? 1 : Number(process.env.EVAL_REPEATS ?? 3);
const mode = fast ? "rules-only" : `rules+claude:${model}`;
const CACHE = join(ROOT, "eval/.cache");

function load(dir: string): Fixture[] {
  return readdirSync(join(ROOT, dir))
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => JSON.parse(readFileSync(join(ROOT, dir, f), "utf8")) as Fixture);
}

const spend = { calls: 0, cached: 0, cost: 0, failures: [] as string[], latencies: [] as number[] };

/** Claude for one ad and repeat, from the cache when we've asked exactly this before. */
function cachedClaude(fx: Fixture, repeat: number) {
  return async (ad: AdInput, det: Flag[]): Promise<LlmResult> => {
    const key = createHash("sha256")
      .update([PROMPT_VERSION, model, systemPrompt(ad), userMessage(ad, det), repeat].join("\n"))
      .digest("hex")
      .slice(0, 24);
    const file = join(CACHE, `${key}.json`);
    if (existsSync(file)) {
      spend.cached++;
      return JSON.parse(readFileSync(file, "utf8")) as LlmResult;
    }
    const r = await runClaude(ad, det, { model });
    spend.calls++;
    spend.cost += r.run.cost_usd ?? 0;
    spend.latencies.push(r.run.latency_ms);
    if (r.status !== "ok") spend.failures.push(`${fx.id}#${repeat}: ${r.run.error}`);
    else writeFileSync(file, JSON.stringify(r)); // failures aren't cached, so they get retried
    return r;
  };
}

/** Flagged rule ids for each repeat of each fixture. */
async function runAll(fixtures: Fixture[]): Promise<Map<string, string[][]>> {
  const out = new Map<string, string[][]>();
  const jobs: (() => Promise<void>)[] = [];
  for (const fx of fixtures) {
    out.set(
      fx.id,
      Array.from({ length: repeats }, () => []),
    );
    for (let r = 0; r < repeats; r++) {
      jobs.push(async () => {
        const res = fast ? prescreen(fx) : await prescreenWithClaude(fx, cachedClaude(fx, r));
        out.get(fx.id)![r] = [...new Set(res.flags.map((f) => f.ruleId))];
      });
    }
  }
  const CONCURRENCY = 6;
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < jobs.length) await jobs[next++]();
    }),
  );
  return out;
}

interface RuleTally {
  tp: number;
  fp: number;
  fn: number;
}

/** Metrics for one repeat (index r) across the fixtures. */
function scoreRepeat(fixtures: Fixture[], got: Map<string, string[][]>, r: number) {
  const perRule = new Map<string, RuleTally>();
  const tally = (id: string) => {
    if (!perRule.has(id)) perRule.set(id, { tp: 0, fp: 0, fn: 0 });
    return perRule.get(id)!;
  };
  let clean = 0;
  let cleanWithFlags = 0;
  for (const fx of fixtures) {
    const g = got.get(fx.id)![r];
    const expected = [...new Set(fx.expected.map((e) => e.ruleId))];
    if (!expected.length) {
      clean++;
      if (g.length) cleanWithFlags++;
    }
    for (const id of expected) {
      if (g.includes(id)) tally(id).tp++;
      else tally(id).fn++;
    }
    for (const id of g.filter((x) => !expected.includes(x))) tally(id).fp++;
  }
  const sum = (k: keyof RuleTally) => [...perRule.values()].reduce((a, t) => a + t[k], 0);
  const [tp, fp, fn] = [sum("tp"), sum("fp"), sum("fn")];
  return {
    precision: tp + fp ? tp / (tp + fp) : 1,
    recall: tp + fn ? tp / (tp + fn) : 1,
    cleanFalseAlarmRate: clean ? cleanWithFlags / clean : 0,
    clean,
    perRule,
  };
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

function score(all: Fixture[], got: Map<string, string[][]>) {
  const fixtures = all.filter(
    (fx) =>
      !filter ||
      fx.expected.some((e) => e.ruleId === filter) ||
      got.get(fx.id)!.some((g) => g.includes(filter)),
  );
  const reps = Array.from({ length: repeats }, (_, r) => scoreRepeat(fixtures, got, r));
  const spread = (k: "precision" | "recall" | "cleanFalseAlarmRate") => ({
    mean: mean(reps.map((x) => x[k])),
    min: Math.min(...reps.map((x) => x[k])),
    max: Math.max(...reps.map((x) => x[k])),
  });

  // An expected rule counts as caught only if every repeat caught it; a high-severity rule that
  // isn't is a critical miss (unstable included).
  const criticalMisses: { fixture: string; ruleId: string; caught: string }[] = [];
  const unstable: { fixture: string; ruleId: string; caught: string; expected: boolean }[] = [];
  const falseAlarms: { fixture: string; ruleId: string; runs: string }[] = [];
  for (const fx of fixtures) {
    const runs = got.get(fx.id)!;
    const expected = new Set(fx.expected.map((e) => e.ruleId));
    for (const id of expected) {
      const n = runs.filter((g) => g.includes(id)).length;
      const caught = `${n}/${repeats}`;
      if (n > 0 && n < repeats)
        unstable.push({ fixture: fx.id, ruleId: id, caught, expected: true });
      if (n < repeats && RULE_BY_ID.get(id)?.severity === "high") {
        criticalMisses.push({ fixture: fx.id, ruleId: id, caught });
      }
    }
    const extra = new Set(runs.flat().filter((id) => !expected.has(id)));
    for (const id of extra) {
      const n = runs.filter((g) => g.includes(id)).length;
      falseAlarms.push({ fixture: fx.id, ruleId: id, runs: `${n}/${repeats}` });
    }
  }

  const perRule: Record<string, RuleTally & { layer?: string }> = {};
  for (const rep of reps) {
    for (const [id, t] of rep.perRule) {
      perRule[id] ??= { tp: 0, fp: 0, fn: 0, layer: RULE_TEXT[id]?.layer };
      perRule[id].tp += t.tp;
      perRule[id].fp += t.fp;
      perRule[id].fn += t.fn;
    }
  }
  return {
    fixtures: fixtures.length,
    clean: reps[0]?.clean ?? 0,
    repeats,
    precision: spread("precision"),
    recall: spread("recall"),
    cleanFalseAlarmRate: spread("cleanFalseAlarmRate"),
    criticalMisses,
    unstable,
    falseAlarms,
    perRule: Object.fromEntries(Object.entries(perRule).sort(([a], [b]) => a.localeCompare(b))),
  };
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const range = (s: { mean: number; min: number; max: number }) =>
  repeats > 1 && s.min !== s.max ? `${pct(s.mean)} (${pct(s.min)}–${pct(s.max)})` : pct(s.mean);

function print(label: string, r: ReturnType<typeof score>) {
  console.log(
    `\n${label}: ${r.fixtures} ads (${r.clean} clean), ${repeats} run${repeats > 1 ? "s" : ""} each`,
  );
  console.log(
    `  precision ${range(r.precision)} · recall ${range(r.recall)} · critical misses ${r.criticalMisses.length} · clean-ad false alarms ${range(r.cleanFalseAlarmRate)}`,
  );
  for (const m of r.criticalMisses) {
    console.log(`  critical miss: ${m.fixture} ${m.ruleId} (caught ${m.caught})`);
  }
  for (const u of r.unstable)
    console.log(`  unstable: ${u.fixture} ${u.ruleId} (caught ${u.caught})`);
  for (const f of r.falseAlarms) console.log(`  false alarm: ${f.fixture} ${f.ruleId} (${f.runs})`);
}

async function main() {
  mkdirSync(CACHE, { recursive: true });
  const devFx = load("fixtures/ads");
  const holdFx = load("fixtures/holdout");
  const dev = score(devFx, await runAll(devFx));
  const holdout = score(holdFx, await runAll(holdFx));
  print(`Development (${mode})`, dev);
  print(`Holdout (${mode}, report only, never tuned against)`, holdout);
  if (!fast) {
    const lat = [...spend.latencies].sort((a, b) => a - b);
    console.log(
      `\nClaude: ${spend.calls} calls (${spend.cached} cached), $${spend.cost.toFixed(4)}${lat.length ? `, median ${(lat[Math.floor(lat.length / 2)] / 1000).toFixed(1)} s` : ""}${spend.failures.length ? `, ${spend.failures.length} failed:\n  ${spend.failures.join("\n  ")}` : ""}`,
    );
  }

  const result = {
    mode,
    model: fast ? null : model,
    rulesVersion: RULES_VERSION,
    promptVersion: fast ? null : PROMPT_VERSION,
    repeats,
    ranAt: new Date().toISOString(),
    development: dev,
    holdout,
    spend: fast
      ? null
      : { calls: spend.calls, cached: spend.cached, costUsd: spend.cost, failures: spend.failures },
  };
  mkdirSync(join(ROOT, "eval/results"), { recursive: true });
  if (!filter) {
    const name = fast ? "latest.json" : `latest-${model}.json`;
    writeFileSync(join(ROOT, "eval/results", name), JSON.stringify(result, null, 2) + "\n");
  }

  // Gate (development set only). Rules-only mode: no critical miss on a rule the engine checks
  // (rules marked "llm" need Claude). Full mode: no critical miss at all, unstable included.
  // Either mode: no drop of more than 3 points against a baseline of the same mode. An API
  // failure fails the gate: those ads weren't evaluated.
  let fail = fast
    ? dev.criticalMisses.some((m) => RULE_TEXT[m.ruleId]?.layer !== "llm")
    : dev.criticalMisses.length > 0 || spend.failures.length > 0;
  const basePath = join(ROOT, fast ? "eval/baseline.json" : `eval/baseline-${model}.json`);
  if (!filter && existsSync(basePath)) {
    const b = JSON.parse(readFileSync(basePath, "utf8")).development;
    const was = (k: "precision" | "recall") => (typeof b[k] === "number" ? b[k] : b[k].mean);
    const drop = (k: "precision" | "recall") => dev[k].mean < was(k) - 0.03;
    if (drop("precision") || drop("recall")) {
      console.log(
        `\nRegression vs baseline: precision ${pct(was("precision"))} → ${pct(dev.precision.mean)}, recall ${pct(was("recall"))} → ${pct(dev.recall.mean)}`,
      );
      fail = true;
    }
  }
  console.log(fail ? "\nGATE: FAIL" : "\nGATE: pass");
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
