// The pre-screen the app and the eval both run. Step 3: the rules engine only, so llmStatus is
// "skipped" and routing keeps every ad out of the fast lane (no AI pass, no fast lane).
// Step 4 adds the Claude layer here: its flags are unioned with the rules engine's, never
// replacing them.
import { hasRateTerms, runRules, RULES_VERSION, type AdInput } from "./deterministic";
import { assessRisk, type SubmitterStats } from "./routing";
import type { Flag, LlmStatus, RiskAssessment } from "./types";

export interface PrescreenRun {
  layer: "det" | "llm";
  model: string | null;
  rules_version: string;
  latency_ms: number;
  error: string | null;
}

export interface Prescreen {
  flags: Flag[];
  risk: RiskAssessment;
  llmStatus: LlmStatus;
  runs: PrescreenRun[];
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

export function prescreen(
  ad: AdInput,
  context: { submitter?: SubmitterStats; recentIssueForProductChannel?: boolean } = {},
): Prescreen {
  const t0 = performance.now();
  const flags = dedupe(runRules(ad));
  const latency = Math.round(performance.now() - t0);
  const llmStatus: LlmStatus = "skipped";
  const risk = assessRisk({
    flags,
    product: ad.product,
    channel: ad.channel,
    source: ad.source,
    hasRateTerms: hasRateTerms(ad.content),
    submitter: context.submitter,
    recentIssueForProductChannel: context.recentIssueForProductChannel,
    llmStatus,
  });
  return {
    flags,
    risk,
    llmStatus,
    runs: [
      { layer: "det", model: null, rules_version: RULES_VERSION, latency_ms: latency, error: null },
    ],
  };
}
