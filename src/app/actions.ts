"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as subs from "@/lib/db/submissions";
import { canReview, canSubmit, PERSONA_COOKIE, personaById } from "@/lib/personas";
import { CHANNELS, PRODUCTS, SOURCES } from "@/lib/prescreen/types";
import { currentPersona } from "@/lib/session";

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

// ---------- Persona switcher

export async function switchPersona(formData: FormData) {
  const p = personaById(String(formData.get("personaId") ?? ""));
  if (!p) return;
  (await cookies()).set(PERSONA_COOKIE, p.id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect(p.role === "marketer" ? "/submissions" : "/queue");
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
  const me = await currentPersona();
  if (!canSubmit(me.role)) return { error: "Switch to a marketer persona to submit ads." };
  const parsed = SubmitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;

  let id: string;
  try {
    id = await subs.submitAd({
      ...v,
      partnerId: v.source === "affiliate" ? (v.partnerId ?? null) : null,
      submitterId: me.id,
    });
  } catch (e) {
    return failure(e, "save the submission");
  }
  revalidatePath("/queue");
  redirect(`/submissions/${id}?created=1`);
}

// ---------- Review

export async function startReview(formData: FormData) {
  const me = await currentPersona();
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
  const me = await currentPersona();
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

const CommentSchema = z.object({
  submissionId: z.uuid(),
  body: z.string().trim().min(1, "Write a comment").max(2000),
});

export async function comment(_prev: FormState, formData: FormData): Promise<FormState> {
  const me = await currentPersona();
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
  const me = await currentPersona();
  const parsed = ResubmitSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const v = parsed.data;
  const detail = await subs.getSubmission(v.submissionId);
  if (!detail) return { error: "Submission not found." };
  if (detail.versions[0]?.content.trim() === v.content) {
    return { fieldErrors: { content: "Nothing changed. Edit the copy before resubmitting." } };
  }
  try {
    const n = await subs.resubmit({
      submissionId: v.submissionId,
      authorId: me.id,
      content: v.content,
      note: v.note ?? null,
    });
    revalidatePath(`/submissions/${v.submissionId}`);
    revalidatePath("/queue");
    return { ok: true, message: `Version ${n} submitted for review.` };
  } catch (e) {
    return failure(e, "resubmit");
  }
}
