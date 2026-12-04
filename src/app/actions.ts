"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as subs from "@/lib/db/submissions";
import * as auth from "@/lib/db/auth";
import { firstVersionIds, prescreenVersion } from "@/lib/db/prescreen";
import { canReview, canSubmit, homeFor } from "@/lib/roles";
import { MAX_BATCH } from "@/lib/batch";
import { CHANNELS, PRODUCTS, SOURCES } from "@/lib/prescreen/types";
import { currentUser, SESSION_COOKIE } from "@/lib/session";

// Server actions are reachable by direct POST. Inputs are validated here; the rules
// (who may do what, in which state) are enforced by the Postgres functions behind
// src/lib/db, and their messages are shown to the user as-is.

export interface FormState {
  ok?: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
  message?: string;
}

const MAX_CONTENT = 5000;

function fieldErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

/** Database rule violations are user-facing; anything else is logged and kept generic. */
function failure(e: unknown, what: string): FormState {
  if (e instanceof subs.WorkflowError) return { error: e.message };
  console.error(`${what} failed:`, e);
  return { error: `Couldn't ${what}. Try again in a moment.` };
}

const blankToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

// ---------- Sign in / out

const SignInSchema = z.object({
  email: z.string().trim().min(1, "Enter your email").max(254),
  password: z.string().min(1, "Enter your password").max(200),
});

/** Only same-site paths, so the next= parameter can't send someone to another site. */
function safeNext(v: FormDataEntryValue | null): string | null {
  const s = typeof v === "string" ? v : "";
  return s.startsWith("/") && !s.startsWith("//") && !s.startsWith("/\\") && !s.startsWith("/login")
    ? s
    : null;
}

export async function signIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = SignInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  let session;
  try {
    session = await auth.signIn(parsed.data.email, parsed.data.password);
  } catch (e) {
    if (e instanceof auth.SignInError) {
      return { error: sentence(e.message) };
    }
    console.error("sign in failed:", e);
    return { error: "Couldn't sign in. Try again in a moment." };
  }
  if (!session) return { error: "That email and password don't match an account." };
  await setSessionCookie(session);
  const user = await auth.userForSession(session.token);
  redirect(safeNext(formData.get("next")) ?? homeFor(user?.role ?? "reviewer"));
}

async function setSessionCookie(session: { token: string; expiresAt: Date }) {
  (await cookies()).set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: session.expiresAt,
  });
}

const sentence = (m: string) =>
  m.charAt(0).toUpperCase() + m.slice(1) + (m.endsWith(".") ? "" : ".");

const SignUpSchema = z.object({
  name: z.string().trim().min(2, "Enter your name").max(80, "Keep your name under 80 characters"),
  email: z.email("Enter a valid email address").trim().max(254),
  password: z
    .string()
    .min(10, "Use at least 10 characters")
    .max(200, "Keep it under 200 characters"),
});

/** New accounts are marketers; an admin grants reviewer access (set_user_role). */
export async function signUp(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = SignUpSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  let session;
  try {
    session = await auth.signUp(parsed.data.name, parsed.data.email, parsed.data.password);
  } catch (e) {
    if (e instanceof auth.SignInError) return { error: sentence(e.message) };
    console.error("sign up failed:", e);
    return { error: "Couldn't create your account. Try again in a moment." };
  }
  await setSessionCookie(session);
  redirect("/submissions?welcome=1");
}

const RoleSchema = z.object({
  userId: z.uuid(),
  role: z.enum(["marketer", "reviewer", "senior_reviewer", "admin"]),
});

export async function setRole(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  const parsed = RoleSchema.safeParse({
    userId: formData.get("userId"),
    role: formData.get("role"),
  });
  if (!parsed.success) return { error: "Pick a role." };
  try {
    await auth.setUserRole(me.id, parsed.data.userId, parsed.data.role);
  } catch (e) {
    if (e instanceof auth.SignInError) return { error: sentence(e.message) };
    console.error("set role failed:", e);
    return { error: "Couldn't change the role. Try again in a moment." };
  }
  revalidatePath("/admin/people");
  return { ok: true, message: "Role updated." };
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    try {
      await auth.signOut(token);
    } catch (e) {
      console.error("sign out failed:", e); // the cookie is still cleared below
    }
  }
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}

// ---------- Submit

const SubmitSchema = z
  .object({
    title: z.string().trim().min(3, "Give the ad a short title").max(120),
    product: z.enum(PRODUCTS, { error: "Pick a product" }),
    channel: z.enum(CHANNELS, { error: "Pick a channel" }),
    source: z.enum(SOURCES, { error: "Pick a source" }),
    partnerId: z.preprocess(blankToNull, z.uuid().nullable()),
    launchDate: z.iso.date({ error: "Pick the launch date" }),
    content: z
      .string()
      .trim()
      .min(20, "Paste the full ad copy (at least 20 characters)")
      .max(MAX_CONTENT, `Keep it under ${MAX_CONTENT.toLocaleString()} characters`),
  })
  .refine((v) => v.source !== "affiliate" || v.partnerId, {
    path: ["partnerId"],
    message: "Affiliate ads need a partner",
  });

export async function submitAd(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!canSubmit(me.role)) return { error: "Only marketers submit ads." };
  const parsed = SubmitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;

  let id: string;
  try {
    const created = await subs.submitAd({
      ...v,
      partnerId: v.source === "affiliate" ? (v.partnerId ?? null) : null,
      submitterId: me.id,
    });
    id = created.submissionId;
    await prescreenVersion(created.versionId); // never throws: an unscreened ad is still reviewable
  } catch (e) {
    return failure(e, "save the submission");
  }
  revalidatePath("/queue");
  redirect(`/submissions/${id}?created=1`);
}

// ---------- Submit a batch

const BatchAdSchema = z.object({
  title: z.string().trim().min(3, "Give the ad a short title").max(120),
  channel: z.enum(CHANNELS, { error: "Pick a channel" }),
  content: z
    .string()
    .trim()
    .min(20, "Paste the full ad copy (at least 20 characters)")
    .max(MAX_CONTENT, `Keep it under ${MAX_CONTENT.toLocaleString()} characters`),
});

const BatchSchema = z
  .object({
    name: z.string().trim().min(3, "Name the batch (e.g. the campaign)").max(120),
    product: z.enum(PRODUCTS, { error: "Pick a product" }),
    source: z.enum(SOURCES, { error: "Pick a source" }),
    partnerId: z.preprocess(blankToNull, z.uuid().nullable()),
    launchDate: z.iso.date({ error: "Pick the launch date" }),
    ads: z
      .array(BatchAdSchema)
      .min(1, "Add at least one ad")
      .max(MAX_BATCH, `A batch holds up to ${MAX_BATCH} ads`),
  })
  .refine((v) => v.source !== "affiliate" || v.partnerId, {
    path: ["partnerId"],
    message: "Affiliate ads need a partner",
  });

/** Field errors keyed by path: "name", "ads", "ads.2.content". */
function pathErrors(err: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of err.issues) out[issue.path.join(".") || "form"] ??= issue.message;
  return out;
}

export async function submitBatch(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!canSubmit(me.role)) return { error: "Only marketers submit ads." };
  let ads: unknown;
  try {
    ads = JSON.parse(String(formData.get("ads") ?? "[]"));
  } catch {
    return { error: "Couldn't read the ads. Reload the page and try again." };
  }
  const parsed = BatchSchema.safeParse({ ...Object.fromEntries(formData), ads });
  if (!parsed.success) {
    return { fieldErrors: pathErrors(parsed.error), error: "Fix the highlighted fields." };
  }
  const v = parsed.data;
  let batchId: string;
  try {
    const created = await subs.submitBatch({
      ...v,
      partnerId: v.source === "affiliate" ? v.partnerId : null,
      submitterId: me.id,
    });
    batchId = created.batchId;
    const versionIds = await firstVersionIds(created.submissionIds).catch((e) => {
      console.error("pre-screen skipped for batch:", e);
      return [] as string[];
    });
    await Promise.all(versionIds.map((id) => prescreenVersion(id)));
  } catch (e) {
    return failure(e, "submit the batch");
  }
  revalidatePath("/queue");
  revalidatePath("/submissions");
  redirect(`/batches/${batchId}?created=1`);
}

// ---------- Review

export async function startReview(formData: FormData) {
  const me = await currentUser();
  const id = z.uuid().parse(formData.get("submissionId"));
  if (!canReview(me.role)) return;
  try {
    await subs.startReview(id, me.id);
  } catch (e) {
    // The page re-renders with the current state; the panel explains why it can't be reviewed.
    if (!(e instanceof subs.WorkflowError)) throw e;
  }
  revalidatePath(`/submissions/${id}`);
}

const DecideSchema = z
  .object({
    submissionId: z.uuid(),
    versionId: z.uuid(),
    kind: z.enum(["approve", "approve_with_changes", "request_changes", "reject"], {
      error: "Choose a decision",
    }),
    comment: z.preprocess(blankToNull, z.string().trim().max(2000).nullable()),
  })
  .refine((v) => v.kind === "approve" || (v.comment && v.comment.length >= 5), {
    path: ["comment"],
    message: "Explain the decision: a comment is required unless you approve as is",
  });

export async function decide(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!canReview(me.role)) return { error: "Only reviewers can make decisions." };
  const parsed = DecideSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;

  // The database decides the current version; make sure that's the one the reviewer read.
  const detail = await subs.getSubmission(v.submissionId);
  if (!detail) return { error: "Submission not found." };
  if (detail.versions[0]?.id !== v.versionId) {
    return { error: "A newer version was submitted. Reload to review it." };
  }

  try {
    const { approvalCode, qaSampled } = await subs.decide({
      submissionId: v.submissionId,
      reviewerId: me.id,
      kind: v.kind,
      comment: v.comment ?? null,
    });
    revalidatePath(`/submissions/${v.submissionId}`);
    revalidatePath("/queue");
    return {
      ok: true,
      message: approvalCode
        ? `Approved. Approval code ${approvalCode}.${qaSampled ? " Picked for a senior QA check." : ""}`
        : "Decision recorded.",
    };
  } catch (e) {
    return failure(e, "record the decision");
  }
}

const FlagSchema = z
  .object({
    submissionId: z.uuid(),
    flagId: z.uuid(),
    disposition: z.enum(["accepted", "dismissed", "open"]),
    // Accept and Undo send no reason field at all
    reason: z.preprocess((v) => blankToNull(v ?? null), z.string().trim().max(500).nullable()),
  })
  .refine((v) => v.disposition !== "dismissed" || (v.reason && v.reason.length >= 3), {
    path: ["reason"],
    message: "Say why it isn't an issue",
  });

/** Accept or dismiss a flag. The database checks the reviewer and logs the event. */
export async function setFlag(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  if (!canReview(me.role)) return { error: "Only reviewers can decide flags." };
  const parsed = FlagSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  try {
    await subs.setFlagDisposition({
      actorId: me.id,
      flagId: v.flagId,
      disposition: v.disposition,
      reason: v.reason ?? null,
    });
  } catch (e) {
    return failure(e, "update the flag");
  }
  revalidatePath(`/submissions/${v.submissionId}`);
  return { ok: true };
}

const CommentSchema = z.object({
  submissionId: z.uuid(),
  body: z.string().trim().min(1, "Write a comment").max(2000),
});

export async function comment(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  const parsed = CommentSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const detail = await subs.getSubmission(v.submissionId);
  if (!detail) return { error: "Submission not found." };
  if (!canReview(me.role) && detail.submission.submitter_id !== me.id) {
    return { error: "Only the submitter and reviewers can comment." };
  }
  try {
    await subs.addComment(v.submissionId, me.id, v.body);
  } catch (e) {
    return failure(e, "post the comment");
  }
  revalidatePath(`/submissions/${v.submissionId}`);
  return { ok: true };
}

// ---------- Resubmit

const ResubmitSchema = z.object({
  submissionId: z.uuid(),
  content: z
    .string()
    .trim()
    .min(20, "Paste the full revised ad copy")
    .max(MAX_CONTENT, `Keep it under ${MAX_CONTENT.toLocaleString()} characters`),
  note: z.preprocess(blankToNull, z.string().trim().max(2000).nullable()),
});

export async function resubmitAd(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  const parsed = ResubmitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const detail = await subs.getSubmission(v.submissionId);
  if (!detail) return { error: "Submission not found." };
  if (detail.versions[0]?.content.trim() === v.content) {
    return { fieldErrors: { content: "Nothing changed. Edit the copy before resubmitting." } };
  }
  try {
    const { versionId, versionNo: n } = await subs.resubmit({
      submissionId: v.submissionId,
      authorId: me.id,
      content: v.content,
      note: v.note ?? null,
    });
    await prescreenVersion(versionId);
    revalidatePath(`/submissions/${v.submissionId}`);
    revalidatePath("/queue");
    return { ok: true, message: `Version ${n} submitted for review.` };
  } catch (e) {
    return failure(e, "resubmit");
  }
}

// ---------- Senior QA

const QaSchema = z
  .object({
    sampleId: z.uuid(),
    outcome: z.enum(["confirmed", "defect"]),
    notes: z.preprocess((v) => blankToNull(v ?? null), z.string().trim().max(2000).nullable()),
  })
  .refine((v) => v.outcome !== "defect" || (v.notes && v.notes.length >= 3), {
    path: ["notes"],
    message: "Say what the defect is",
  });

/** Complete a QA sample. The database checks the role, separation of duties and logs it. */
export async function completeQa(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentUser();
  if (me.role !== "senior_reviewer") return { error: "Only senior reviewers complete QA samples." };
  const parsed = QaSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  try {
    await subs.completeQaSample({
      reviewerId: me.id,
      sampleId: v.sampleId,
      outcome: v.outcome,
      notes: v.notes ?? null,
    });
  } catch (e) {
    return failure(e, "save the QA result");
  }
  revalidatePath("/qa");
  revalidatePath("/metrics");
  return {
    ok: true,
    message: v.outcome === "confirmed" ? "Approval confirmed." : "Defect recorded.",
  };
}
