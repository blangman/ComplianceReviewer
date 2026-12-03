import "server-only";
import type { DecisionKind, SubmissionStatus } from "@/lib/labels";
import type { Channel, Product, Route, Source } from "@/lib/prescreen/types";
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
  current_version: number;
  approval_code: string | null;
  launch_date: string | null;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  partner: { id: string; name: string } | null;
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
  risk_score, current_version, approval_code, launch_date, due_at, created_at, updated_at,
  partner:partners(id, name),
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
}

export async function listSubmissions(f: QueueFilters = {}): Promise<SubmissionRow[]> {
  let q = db().from("submissions").select(SUBMISSION_SELECT);
  if (f.statuses?.length) q = q.in("status", f.statuses);
  if (f.product) q = q.eq("product", f.product);
  if (f.route) q = q.eq("route", f.route);
  if (f.partnerId) q = q.eq("partner_id", f.partnerId);
  if (f.submitterId) q = q.eq("submitter_id", f.submitterId);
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

// ---------- Writes. Each state change writes its audit event before returning.

async function audit(
  submissionId: string,
  actorId: string,
  action: string,
  payload: Record<string, unknown> = {},
) {
  must(
    await db()
      .from("audit_events")
      .insert({ submission_id: submissionId, actor_id: actorId, action, payload }),
  );
}

export interface NewSubmission {
  title: string;
  product: Product;
  channel: Channel;
  source: Source;
  partnerId: string | null;
  launchDate: string | null;
  dueAt: Date;
  content: string;
  submitterId: string;
  createdAt?: Date; // seed script only
}

export async function createSubmission(s: NewSubmission): Promise<string> {
  const created = must(
    await db()
      .from("submissions")
      .insert({
        title: s.title,
        product: s.product,
        channel: s.channel,
        source: s.source,
        partner_id: s.partnerId,
        submitter_id: s.submitterId,
        launch_date: s.launchDate,
        due_at: s.dueAt.toISOString(),
        ...(s.createdAt ? { created_at: s.createdAt.toISOString() } : {}),
      })
      .select("id")
      .single(),
  ) as { id: string };

  const v = await db()
    .from("versions")
    .insert({
      submission_id: created.id,
      version_no: 1,
      content: s.content,
      created_by: s.submitterId,
    })
    .select("id")
    .single();
  if (v.error) {
    // No audit row yet, so the orphan can still be removed.
    await db().from("submissions").delete().eq("id", created.id);
    throw new Error(v.error.message);
  }

  await audit(created.id, s.submitterId, "submitted", {
    version: 1,
    title: s.title,
    product: s.product,
    channel: s.channel,
    source: s.source,
  });
  return created.id;
}

export async function assignToMe(submissionId: string, reviewerId: string) {
  must(
    await db()
      .from("submissions")
      .update({ assignee_id: reviewerId, status: "in_review" })
      .eq("id", submissionId)
      .in("status", ["submitted", "in_review"]),
  );
  await audit(submissionId, reviewerId, "assigned");
}

export async function addComment(
  submissionId: string,
  versionId: string | null,
  authorId: string,
  body: string,
) {
  must(
    await db()
      .from("comments")
      .insert({ submission_id: submissionId, version_id: versionId, author_id: authorId, body }),
  );
  await audit(submissionId, authorId, "commented", { excerpt: body.slice(0, 140) });
}

const DECISION_STATUS: Record<DecisionKind, SubmissionStatus> = {
  approve: "approved",
  approve_with_changes: "approved",
  request_changes: "changes_requested",
  reject: "rejected",
};

export async function decide(args: {
  submissionId: string;
  versionId: string;
  reviewerId: string;
  kind: DecisionKind;
  comment: string | null;
}): Promise<{ approvalCode: string | null }> {
  const status = DECISION_STATUS[args.kind];
  const approvalCode =
    status === "approved" ? (must(await db().rpc("next_approval_code")) as string) : null;

  // Guard against double decisions: only move from a reviewable state.
  const updated = must(
    await db()
      .from("submissions")
      .update({
        status,
        assignee_id: args.reviewerId,
        ...(approvalCode ? { approval_code: approvalCode } : {}),
      })
      .eq("id", args.submissionId)
      .in("status", ["submitted", "in_review"])
      .select("id"),
  ) as { id: string }[];
  if (updated.length === 0) throw new Error("This submission is no longer awaiting a decision.");

  must(
    await db().from("decisions").insert({
      submission_id: args.submissionId,
      version_id: args.versionId,
      reviewer_id: args.reviewerId,
      kind: args.kind,
      comment: args.comment,
    }),
  );
  await audit(args.submissionId, args.reviewerId, "decided", {
    kind: args.kind,
    comment: args.comment,
    approval_code: approvalCode,
  });
  return { approvalCode };
}

export async function resubmit(args: {
  submissionId: string;
  authorId: string;
  content: string;
  note: string | null;
}): Promise<number> {
  const s = must(
    await db()
      .from("submissions")
      .select("current_version, status, submitter_id")
      .eq("id", args.submissionId)
      .single(),
  ) as { current_version: number; status: SubmissionStatus; submitter_id: string };
  if (s.status !== "changes_requested")
    throw new Error("Only ads with changes requested can be resubmitted.");

  const next = s.current_version + 1;
  const v = must(
    await db()
      .from("versions")
      .insert({
        submission_id: args.submissionId,
        version_no: next,
        content: args.content,
        created_by: args.authorId,
      })
      .select("id")
      .single(),
  ) as { id: string };
  must(
    await db()
      .from("submissions")
      .update({ current_version: next, status: "submitted" })
      .eq("id", args.submissionId),
  );
  if (args.note) {
    must(
      await db().from("comments").insert({
        submission_id: args.submissionId,
        version_id: v.id,
        author_id: args.authorId,
        body: args.note,
      }),
    );
  }
  await audit(args.submissionId, args.authorId, "resubmitted", { version: next, note: args.note });
  return next;
}
