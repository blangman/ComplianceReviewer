// The pre-screen the app and the eval both run: the rules engine first, then Claude.
// Results are a union: Claude can add flags but never remove or replace the rules engine's.
// If Claude doesn't run or fails, llmStatus is not "ok" and routing keeps the ad out of the
// fast lane (the database enforces the same floor in record_prescreen).
import { hasRateTerms, runRules, RULES_VERSION, type AdInput } from "./deterministic";
import type { LlmResult } from "./llm";
import { assessRisk, type SubmitterStats } from "./routing";
import type { Flag, LlmStatus, RiskAssessment } from "./types";

export interface PrescreenRun {
  layer: "det" | "llm";
  model: string | null;
  prompt_hash?: string | null;
  rules_version: string;
  tokens_in?: number | null;
  tokens_out?: number | null;
  cost_usd?: number | null;
  latency_ms: number;
  error: string | null;
}

export interface Prescreen {
  flags: Flag[];
  risk: RiskAssessment;
  llmStatus: LlmStatus;
  runs: PrescreenRun[];
}

export interface PrescreenContext {
  submitter?: SubmitterStats;
  recentIssueForProductChannel?: boolean;
}

/** Same rule and same span (or same missing element) is one flag. */
export function dedupe(flags: Flag[]): Flag[] {
  const seen = new Set<string>();
  return flags.filter((f) => {
    const key = `${f.ruleId}|${f.kind === "present" ? f.quote : f.missingElement}|${f.start ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const overlaps = (a: Flag, b: Flag) =>
  a.start !== undefined &&
  b.start !== undefined &&
  a.end !== undefined &&
  b.end !== undefined &&
  a.start < b.end &&
  b.start < a.end;

/**
 * Union of both layers. Every rules-engine flag is kept. A Claude flag is added unless the rules
 * engine already covers it: a missing element under the same rule, or a quote overlapping one
 * of the same rule. Claude's other findings for that rule (a second phrase) are kept.
 */
export function union(det: Flag[], llm: Flag[]): Flag[] {
  const extra = llm.filter(
    (l) =>
      !det.some(
        (d) =>
          d.ruleId === l.ruleId &&
          (d.kind === "missing" && l.kind === "missing" ? true : overlaps(d, l)),
      ),
  );
  return dedupe([...det, ...extra]);
}

function assemble(
  ad: AdInput,
  flags: Flag[],
  llmStatus: LlmStatus,
  runs: PrescreenRun[],
  ctx: PrescreenContext,
): Prescreen {
  const risk = assessRisk({
    flags,
    product: ad.product,
    channel: ad.channel,
    source: ad.source,
    hasRateTerms: hasRateTerms(ad.content),
    submitter: ctx.submitter,
    recentIssueForProductChannel: ctx.recentIssueForProductChannel,
    llmStatus,
  });
  return { flags, risk, llmStatus, runs };
}

function rulesEngine(ad: AdInput): { flags: Flag[]; run: PrescreenRun } {
  const t0 = performance.now();
  const flags = dedupe(runRules(ad));
  return {
    flags,
    run: {
      layer: "det",
      model: null,
      rules_version: RULES_VERSION,
      latency_ms: Math.round(performance.now() - t0),
      error: null,
    },
  };
}

/** Rules engine only (no API call). Claude counts as skipped, so never the fast lane. */
export function prescreen(ad: AdInput, ctx: PrescreenContext = {}): Prescreen {
  const det = rulesEngine(ad);
  return assemble(ad, det.flags, "skipped", [det.run], ctx);
}

/**
 * Both layers. `claude` runs the Claude layer given the rules-engine flags (injected so the eval
 * can cache responses and tests can fake it); pass null to skip it (e.g. over the rate limit).
 */
export async function prescreenWithClaude(
  ad: AdInput,
  claude: ((ad: AdInput, det: Flag[]) => Promise<LlmResult>) | null,
  ctx: PrescreenContext = {},
  skippedReason?: string,
): Promise<Prescreen> {
  const det = rulesEngine(ad);
  if (!claude) {
    const runs = [det.run];
    if (skippedReason) {
      runs.push({
        layer: "llm",
        model: null,
        rules_version: RULES_VERSION,
        latency_ms: 0,
        error: skippedReason,
      });
    }
    return assemble(ad, det.flags, "skipped", runs, ctx);
  }
  const llm = await claude(ad, det.flags);
  const flags = llm.status === "ok" ? union(det.flags, llm.flags) : det.flags;
  return assemble(
    ad,
    flags,
    llm.status,
    [det.run, { layer: "llm", rules_version: RULES_VERSION, ...llm.run }],
    ctx,
  );
}
