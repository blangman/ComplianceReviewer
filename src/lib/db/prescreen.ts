import "server-only";
import { runClaude } from "@/lib/prescreen/llm";
import { prescreenWithClaude, type Prescreen } from "@/lib/prescreen/prescreen";
import type {
  Channel,
  FlagDisposition,
  FlagKind,
  Layer,
  Product,
  Severity,
  Source,
} from "@/lib/prescreen/types";
import { db, must } from "./client";

export interface FlagRow {
  id: string;
  rule_id: string | null;
  severity: Severity;
  kind: FlagKind;
  quote: string | null;
  missing_element: string | null;
  start_offset: number | null;
  end_offset: number | null;
  explanation: string;
  suggested_fix: string | null;
  layer: Layer;
  confidence: number | string | null;
  verification: "verbatim" | "absence_confirmed" | "unverified";
  disposition: FlagDisposition;
  dismiss_reason: string | null;
  decided_at: string | null;
  rule: { title: string; citation: string } | null;
}

export async function getFlags(versionId: string): Promise<FlagRow[]> {
  return must(
    await db()
      .from("flags")
      .select(
        "id, rule_id, severity, kind, quote, missing_element, start_offset, end_offset, explanation, suggested_fix, layer, confidence, verification, disposition, dismiss_reason, decided_at, rule:rules(title, citation)",
      )
      .eq("version_id", versionId)
      .order("start_offset", { ascending: true, nullsFirst: false }),
  ) as unknown as FlagRow[];
}

/** Demo guardrail: Claude calls per submitter per hour (PRESCREEN_RATE_LIMIT_PER_HOUR). */
async function overClaudeLimit(submitterId: string): Promise<boolean> {
  const limit = Number(process.env.PRESCREEN_RATE_LIMIT_PER_HOUR ?? 60);
  const { count, error } = await db()
    .from("prescreen_runs")
    .select("id, versions!inner(submissions!inner(submitter_id))", { count: "exact", head: true })
    .eq("layer", "llm")
    .gte("created_at", new Date(Date.now() - 3600_000).toISOString())
    .eq("versions.submissions.submitter_id", submitterId);
  if (error) throw new Error(error.message);
  return (count ?? 0) >= limit;
}

/**
 * Runs the pre-screen on a version and stores it through record_prescreen(), which re-checks
 * every quote against the stored text, applies the route floors and writes the audit event.
 * Never throws: the ad is already saved, and an unscreened ad still shows up for review.
 */
export async function prescreenVersion(versionId: string): Promise<Prescreen | null> {
  try {
    const v = must(
      await db()
        .from("versions")
        .select("id, content, submission:submissions(product, channel, source, submitter_id)")
        .eq("id", versionId)
        .single(),
    ) as unknown as {
      id: string;
      content: string;
      submission: { product: Product; channel: Channel; source: Source; submitter_id: string };
    };
    const stats = must(
      await db().rpc("submitter_stats", { p_user_id: v.submission.submitter_id }),
    ) as { decided: number; first_pass_rate: number | null }[];
    const s = stats[0];
    const ad = { content: v.content, ...v.submission };
    const ctx = {
      submitter:
        s && s.first_pass_rate !== null
          ? { submissions: s.decided, firstPassRate: Number(s.first_pass_rate) }
          : undefined,
    };
    const limited = await overClaudeLimit(v.submission.submitter_id);
    const result = await prescreenWithClaude(
      ad,
      limited ? null : runClaude,
      ctx,
      limited ? "skipped: submitter over the hourly AI pre-screen limit" : undefined,
    );
    const { error } = await db().rpc("record_prescreen", {
      p_version_id: versionId,
      p_runs: result.runs,
      p_flags: result.flags.map((f) => ({
        layer: f.layer,
        kind: f.kind,
        rule_id: f.ruleId,
        severity: f.severity,
        quote: f.quote ?? null,
        missing_element: f.kind === "missing" ? f.missingElement : null,
        explanation: f.explanation,
        suggested_fix: f.suggestedFix ?? null,
        confidence: f.confidence ?? null,
        verification: f.verification ?? null,
      })),
      p_route: result.risk.route,
      p_risk_score: result.risk.score,
      p_breakdown: result.risk.breakdown,
      p_llm_status: result.llmStatus,
    });
    if (error) throw new Error(error.message);
    return result;
  } catch (e) {
    console.error(`pre-screen of version ${versionId} failed:`, e);
    return null;
  }
}

/** Version ids for submissions just created (version 1 of each). */
export async function firstVersionIds(submissionIds: string[]): Promise<string[]> {
  if (!submissionIds.length) return [];
  const rows = must(
    await db()
      .from("versions")
      .select("id, submission_id")
      .in("submission_id", submissionIds)
      .eq("version_no", 1),
  ) as { id: string; submission_id: string }[];
  return submissionIds
    .map((id) => rows.find((r) => r.submission_id === id)?.id)
    .filter(Boolean) as string[];
}

export interface RuleRow {
  id: string;
  version: number;
  enabled: boolean;
  updated_at: string;
}

/** Version and status of each rule as stored (the rule text itself lives in code, see rule-text.ts). */
export async function getRuleRows(): Promise<RuleRow[]> {
  return must(await db().from("rules").select("id, version, enabled, updated_at")) as RuleRow[];
}

export interface LlmRunRow {
  model: string | null;
  error: string | null;
  latency_ms: number | null;
  cost_usd: number | null;
}

/** The Claude run for a version, if one was attempted (its error explains an "unavailable"). */
export async function getLlmRun(versionId: string): Promise<LlmRunRow | null> {
  const rows = must(
    await db()
      .from("prescreen_runs")
      .select("model, error, latency_ms, cost_usd")
      .eq("version_id", versionId)
      .eq("layer", "llm")
      .order("created_at", { ascending: false })
      .limit(1),
  ) as LlmRunRow[];
  return rows[0] ?? null;
}
