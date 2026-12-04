import "server-only";
import type { DecisionKind, SubmissionStatus } from "@/lib/labels";
import type { Channel, Product, RiskFactor, Route, Source } from "@/lib/prescreen/types";
import { db, must } from "./client";

// ---------- Row shapes (hand-written to match supabase/migrations; swap for generated types later)

export interface PersonRef {
  id: string;
  name: string;
}

export interface SubmissionRow {
  id: string;
  title: string;
  product: Product;
  channel: Channel;
  source: Source;
  partner_id: string | null;
  submitter_id: string;
  assignee_id: string | null;
  status: SubmissionStatus;
  route: Route | null;
  risk_score: number | null;
  risk_breakdown: RiskFactor[] | null;
  current_version: number;
  approval_code: string | null;
  qa_sampled: boolean;
  llm_status: "ok" | "unavailable" | "skipped" | null;
  launch_date: string | null;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  partner: { id: string; name: string } | null;
  batch_id: string | null;
  batch: { id: string; name: string } | null;
  submitter: PersonRef;
  assignee: PersonRef | null;
}

export interface VersionRow {
  id: string;
  version_no: number;
  content: string;
  created_at: string;
  author: PersonRef;
}

export interface DecisionRow {
  id: string;
  kind: DecisionKind;
  comment: string | null;
  created_at: string;
  version_id: string;
  reviewer: PersonRef;
}

export interface CommentRow {
  id: string;
  body: string;
  created_at: string;
  version_id: string | null;
  author: PersonRef;
}

export interface AuditRow {
  id: number;
  action: string;
  payload: Record<string, unknown>;
  created_at: string;
  actor: PersonRef | null;
}

export interface PartnerRow {
  id: string;
  name: string;
  kind: "affiliate" | "in_house_team";
  status: string;
}

const SUBMISSION_SELECT = `
  id, title, product, channel, source, partner_id, submitter_id, assignee_id, status, route,
  risk_score, risk_breakdown, current_version, approval_code, launch_date, due_at, created_at, updated_at,
  qa_sampled, llm_status, batch_id,
  partner:partners(id, name),
  batch:submission_batches(id, name),
  submitter:app_users!submissions_submitter_id_fkey(id, name),
  assignee:app_users!submissions_assignee_id_fkey(id, name)
`;

// ---------- Reads

export interface QueueFilters {
  statuses?: SubmissionStatus[];
  product?: Product;
  route?: Route;
  partnerId?: string;
  submitterId?: string;
  excludeSubmitterId?: string; // reviewers never see their own submissions in the queue
}

export async function listSubmissions(f: QueueFilters = {}): Promise<SubmissionRow[]> {
  let q = db().from("submissions").select(SUBMISSION_SELECT);
  if (f.statuses?.length) q = q.in("status", f.statuses);
  if (f.product) q = q.eq("product", f.product);
  if (f.route) q = q.eq("route", f.route);
  if (f.partnerId) q = q.eq("partner_id", f.partnerId);
  if (f.submitterId) q = q.eq("submitter_id", f.submitterId);
  if (f.excludeSubmitterId) q = q.neq("submitter_id", f.excludeSubmitterId);
  q = q.eq("is_simulated", false); // simulated history is for the metrics page only
  q = q.order("due_at", { ascending: true, nullsFirst: false }).limit(200);
  return must(await q) as unknown as SubmissionRow[];
}

export async function listPartners(): Promise<PartnerRow[]> {
  return must(
    await db().from("partners").select("id, name, kind, status").order("name"),
  ) as PartnerRow[];
}

export interface SubmissionDetail {
  submission: SubmissionRow;
  versions: VersionRow[];
  decisions: DecisionRow[];
  comments: CommentRow[];
  audit: AuditRow[];
}

export async function getSubmission(id: string): Promise<SubmissionDetail | null> {
  const sub = await db().from("submissions").select(SUBMISSION_SELECT).eq("id", id).maybeSingle();
  if (sub.error) throw new Error(sub.error.message);
  if (!sub.data) return null;

  const [versions, decisions, comments, audit] = await Promise.all([
    db()
      .from("versions")
      .select("id, version_no, content, created_at, author:app_users(id, name)")
      .eq("submission_id", id)
      .order("version_no", { ascending: false }),
    db()
      .from("decisions")
      .select("id, kind, comment, created_at, version_id, reviewer:app_users(id, name)")
      .eq("submission_id", id)
      .order("created_at", { ascending: false }),
    db()
      .from("comments")
      .select("id, body, created_at, version_id, author:app_users(id, name)")
      .eq("submission_id", id)
      .order("created_at", { ascending: true }),
    db()
      .from("audit_events")
      .select("id, action, payload, created_at, actor:app_users(id, name)")
      .eq("submission_id", id)
      .order("created_at", { ascending: false }),
  ]);

  return {
    submission: sub.data as unknown as SubmissionRow,
    versions: must(versions) as unknown as VersionRow[],
    decisions: must(decisions) as unknown as DecisionRow[],
    comments: must(comments) as unknown as CommentRow[],
    audit: must(audit) as unknown as AuditRow[],
  };
}

// ---------- Writes. Every state change is a Postgres function (supabase/migrations/
// 20261203213000_integrity_and_throughput.sql) that makes the change and writes its audit
// event in one transaction, and enforces separation of duties. Never write tables directly.

/** A rule the database enforced (e.g. separation of duties). Safe to show to the user. */
export class WorkflowError extends Error {}

async function call<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const msg = error.message.charAt(0).toUpperCase() + error.message.slice(1);
    throw new WorkflowError(msg.endsWith(".") ? msg : `${msg}.`);
  }
  return data as T;
}

export interface NewSubmission {
  title: string;
  product: Product;
  channel: Channel;
  source: Source;
  partnerId: string | null;
  launchDate: string | null;
  content: string;
  submitterId: string;
}

/** Returns the new submission and version ids. The database computes the due date. */
export async function submitAd(
  s: NewSubmission,
): Promise<{ submissionId: string; versionId: string }> {
  const rows = await call<{ new_submission_id: string; new_version_id: string }[]>("submit_ad", {
    p_submitter_id: s.submitterId,
    p_title: s.title,
    p_product: s.product,
    p_channel: s.channel,
    p_source: s.source,
    p_partner_id: s.partnerId,
    p_launch_date: s.launchDate,
    p_content: s.content,
  });
  return { submissionId: rows[0].new_submission_id, versionId: rows[0].new_version_id };
}

export interface NewBatch {
  name: string;
  product: Product;
  source: Source;
  partnerId: string | null;
  launchDate: string;
  ads: { title: string; channel: Channel; content: string }[];
  submitterId: string;
}

/** All or nothing: one invalid ad and none is submitted (the error names the ad). */
export async function submitBatch(
  b: NewBatch,
): Promise<{ batchId: string; submissionIds: string[] }> {
  const rows = await call<{ batch_id: string; submission_ids: string[] }[]>("submit_batch", {
    p_submitter_id: b.submitterId,
    p_name: b.name,
    p_product: b.product,
    p_source: b.source,
    p_partner_id: b.partnerId,
    p_launch_date: b.launchDate,
    p_ads: b.ads,
  });
  return { batchId: rows[0].batch_id, submissionIds: rows[0].submission_ids };
}

export interface BatchDetail {
  batch: { id: string; name: string; submitter_id: string; created_at: string };
  submissions: SubmissionRow[];
}

export async function getBatch(id: string): Promise<BatchDetail | null> {
  const b = await db()
    .from("submission_batches")
    .select("id, name, submitter_id, created_at")
    .eq("id", id)
    .maybeSingle();
  if (b.error) throw new Error(b.error.message);
  if (!b.data) return null;
  const rows = must(
    await db()
      .from("submissions")
      .select(SUBMISSION_SELECT)
      .eq("batch_id", id)
      .order("batch_position"),
  ) as unknown as SubmissionRow[];
  return { batch: b.data, submissions: rows };
}

/** Opens a review session (reviewer time is measured from here) and assigns the reviewer. */
export async function startReview(submissionId: string, reviewerId: string) {
  await call("start_review", { p_reviewer_id: reviewerId, p_submission_id: submissionId });
}

export async function addComment(submissionId: string, authorId: string, body: string) {
  await call("add_comment", { p_author_id: authorId, p_submission_id: submissionId, p_body: body });
}

export async function decide(args: {
  submissionId: string;
  reviewerId: string;
  kind: DecisionKind;
  comment: string | null;
}): Promise<{ approvalCode: string | null; qaSampled: boolean }> {
  const rows = await call<{ approval_code: string | null; qa_sampled: boolean }[]>(
    "decide_submission",
    {
      p_reviewer_id: args.reviewerId,
      p_submission_id: args.submissionId,
      p_kind: args.kind,
      p_comment: args.comment,
    },
  );
  return { approvalCode: rows[0]?.approval_code ?? null, qaSampled: !!rows[0]?.qa_sampled };
}

/** Returns the new version's id and number. */
export async function resubmit(args: {
  submissionId: string;
  authorId: string;
  content: string;
  note: string | null;
}): Promise<{ versionId: string; versionNo: number }> {
  const versionId = await call<string>("resubmit_ad", {
    p_actor_id: args.authorId,
    p_submission_id: args.submissionId,
    p_content: args.content,
  });
  if (args.note) await addComment(args.submissionId, args.authorId, args.note);
  const row = must(
    await db().from("submissions").select("current_version").eq("id", args.submissionId).single(),
  ) as { current_version: number };
  return { versionId, versionNo: row.current_version };
}

/** Accept (the issue is real) or dismiss (with a reason) one pre-screen flag. */
export async function setFlagDisposition(args: {
  actorId: string;
  flagId: string;
  disposition: "accepted" | "dismissed" | "open";
  reason: string | null;
}) {
  await call("set_flag_disposition", {
    p_actor_id: args.actorId,
    p_flag_id: args.flagId,
    p_disposition: args.disposition,
    p_reason: args.reason,
  });
}

// ---------- Senior QA of sampled fast-lane approvals

export interface QaSampleRow {
  id: string;
  sampled_at: string;
  outcome: "pending" | "confirmed" | "defect";
  notes: string | null;
  completed_at: string | null;
  reviewer: PersonRef | null;
  submission: {
    id: string;
    title: string;
    product: Product;
    channel: Channel;
    source: Source;
    approval_code: string | null;
    is_simulated: boolean;
    partner: { name: string } | null;
  };
  /** Who approved the ad and when (the latest decision). */
  approval: { reviewer: PersonRef; created_at: string } | null;
}

/** QA samples (live and simulated), oldest pending first, then the most recently completed. */
export async function listQaSamples(): Promise<QaSampleRow[]> {
  const rows = must(
    await db()
      .from("qa_samples")
      .select(
        `id, sampled_at, outcome, notes, completed_at,
         reviewer:app_users(id, name),
         submission:submissions!inner(id, title, product, channel, source, approval_code, is_simulated,
           partner:partners(name))`,
      )
      .order("sampled_at", { ascending: true }),
  ) as unknown as Omit<QaSampleRow, "approval">[];
  const ids = rows.map((r) => r.submission.id);
  const decisions = ids.length
    ? (must(
        await db()
          .from("decisions")
          .select("submission_id, created_at, reviewer:app_users(id, name)")
          .in("submission_id", ids)
          .order("created_at", { ascending: false }),
      ) as unknown as { submission_id: string; created_at: string; reviewer: PersonRef }[])
    : [];
  const latest = new Map<string, QaSampleRow["approval"]>();
  for (const d of decisions) {
    if (!latest.has(d.submission_id)) {
      latest.set(d.submission_id, { reviewer: d.reviewer, created_at: d.created_at });
    }
  }
  const withApproval = rows.map((r) => ({ ...r, approval: latest.get(r.submission.id) ?? null }));
  const pending = withApproval.filter((r) => r.outcome === "pending");
  const done = withApproval
    .filter((r) => r.outcome !== "pending")
    .sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
  return [...pending, ...done];
}

export async function completeQaSample(args: {
  reviewerId: string;
  sampleId: string;
  outcome: "confirmed" | "defect";
  notes: string | null;
}) {
  await call("complete_qa_sample", {
    p_reviewer_id: args.reviewerId,
    p_sample_id: args.sampleId,
    p_outcome: args.outcome,
    p_notes: args.notes,
  });
}

// ---------- Queue export

export interface ExportExtras {
  flags: { open: number; accepted: number; dismissed: number; high: number };
  decision: { kind: DecisionKind; reviewer: string; created_at: string } | null;
}

/** Flag counts on each ad's current version and its latest decision, for the CSV export. */
export async function getExportExtras(subs: SubmissionRow[]): Promise<Map<string, ExportExtras>> {
  const ids = subs.map((s) => s.id);
  const out = new Map<string, ExportExtras>(
    subs.map((s) => [
      s.id,
      { flags: { open: 0, accepted: 0, dismissed: 0, high: 0 }, decision: null },
    ]),
  );
  if (!ids.length) return out;
  const current = new Map(subs.map((s) => [s.id, s.current_version]));
  const [flags, decisions] = await Promise.all([
    db()
      .from("flags")
      .select("disposition, severity, version:versions!inner(submission_id, version_no)")
      .in("version.submission_id", ids),
    db()
      .from("decisions")
      .select("submission_id, kind, created_at, reviewer:app_users(name)")
      .in("submission_id", ids)
      .order("created_at", { ascending: false }),
  ]);
  const flagRows = must(flags) as unknown as {
    disposition: "open" | "accepted" | "dismissed";
    severity: string;
    version: { submission_id: string; version_no: number };
  }[];
  for (const f of flagRows) {
    if (current.get(f.version.submission_id) !== f.version.version_no) continue;
    const e = out.get(f.version.submission_id)!;
    e.flags[f.disposition]++;
    if (f.severity === "high" && f.disposition !== "dismissed") e.flags.high++;
  }
  const decisionRows = must(decisions) as unknown as {
    submission_id: string;
    kind: DecisionKind;
    created_at: string;
    reviewer: { name: string } | null;
  }[];
  for (const d of decisionRows) {
    const e = out.get(d.submission_id)!;
    e.decision ??= { kind: d.kind, reviewer: d.reviewer?.name ?? "", created_at: d.created_at };
  }
  return out;
}
