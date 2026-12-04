"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { comment, decide, resubmitAd, startReview, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import type { DecisionKind } from "@/lib/labels";
import { cn } from "@/lib/utils";

function useToast(state: FormState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
    if (state.error) toast.error(state.error);
  }, [state]);
}

const ErrorText = ({ children }: { children?: string }) =>
  children ? <p className="text-xs text-red-700">{children}</p> : null;

export function StartReviewButton({
  submissionId,
  assignee,
}: {
  submissionId: string;
  assignee: string | null;
}) {
  return (
    <form action={startReview} className="flex flex-col gap-3 text-sm">
      <input type="hidden" name="submissionId" value={submissionId} />
      <p className="text-muted-foreground">
        {assignee
          ? `${assignee} is reviewing this. Taking over starts your own review session.`
          : "Start the review to record a decision. Your review time is measured from here."}
      </p>
      <Button type="submit">{assignee ? "Take over review" : "Start review"}</Button>
    </form>
  );
}

const KINDS: { kind: DecisionKind; label: string; hint: string; tone: string }[] = [
  {
    kind: "approve",
    label: "Approve",
    hint: "Runs as written",
    tone: "peer-checked:border-emerald-500 peer-checked:bg-emerald-50",
  },
  {
    kind: "approve_with_changes",
    label: "Approve with changes",
    hint: "Minor edits listed in the comment",
    tone: "peer-checked:border-emerald-500 peer-checked:bg-emerald-50",
  },
  {
    kind: "request_changes",
    label: "Request changes",
    hint: "Marketer revises and resubmits",
    tone: "peer-checked:border-amber-500 peer-checked:bg-amber-50",
  },
  {
    kind: "reject",
    label: "Reject",
    hint: "Can't be fixed with edits",
    tone: "peer-checked:border-red-500 peer-checked:bg-red-50",
  },
];

export function DecisionForm({
  submissionId,
  versionId,
  openFlags = 0,
  acceptedFlags = 0,
  acceptedHigh = 0,
}: {
  submissionId: string;
  versionId: string;
  openFlags?: number;
  acceptedFlags?: number;
  acceptedHigh?: number;
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(decide, {});
  const [picked, setKind] = useState<DecisionKind | null>(null);
  // The same rules decide_submission() enforces, shown up front instead of as an error.
  const blocked: Partial<Record<DecisionKind, string>> = {};
  if (openFlags > 0) {
    const why = `Accept or dismiss ${openFlags === 1 ? "the open flag" : `all ${openFlags} open flags`} first`;
    blocked.approve = why;
    blocked.approve_with_changes = why;
  } else {
    if (acceptedFlags > 0) blocked.approve = "Accepted flags mean the ad needs changes";
    if (acceptedHigh > 0)
      blocked.approve_with_changes = "An accepted high-severity flag needs a resubmission";
  }
  const kind = picked && blocked[picked] ? null : picked;
  const [text, setText] = useState("");
  useToast(state);
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="versionId" value={versionId} />
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">Decision</legend>
        {KINDS.map((k) => (
          <label
            key={k.kind}
            className={cn("cursor-pointer", blocked[k.kind] && "cursor-not-allowed opacity-50")}
          >
            <input
              type="radio"
              name="kind"
              value={k.kind}
              checked={kind === k.kind}
              disabled={!!blocked[k.kind]}
              onChange={() => setKind(k.kind)}
              className="peer sr-only"
            />
            <span
              className={cn(
                "peer-focus-visible:ring-ring/50 flex flex-col rounded-lg border px-3 py-2 text-sm transition-colors peer-focus-visible:ring-3",
                k.tone,
              )}
            >
              <span className="font-medium">{k.label}</span>
              <span className="text-muted-foreground text-xs">{blocked[k.kind] ?? k.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <Textarea
        name="comment"
        rows={4}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          kind === null
            ? "Choose a decision above"
            : kind === "approve"
              ? "Optional note"
              : "Required: what needs to change and why (cite the rule if you can)"
        }
        aria-invalid={!!err.comment}
      />
      <ErrorText>{err.comment}</ErrorText>
      <Button type="submit" disabled={pending || kind === null}>
        {pending ? "Saving…" : "Record decision"}
      </Button>
      <p className="text-muted-foreground text-xs">
        Your decision, name and time go in the activity log. Approvals get an approval code.
      </p>
    </form>
  );
}

export function CommentForm({ submissionId }: { submissionId: string }) {
  // Uncontrolled on purpose: React resets the form after the action completes.
  const [state, action, pending] = useActionState<FormState, FormData>(comment, {});
  useEffect(() => {
    if (state.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={action} className="flex flex-col gap-2 border-t pt-4">
      <input type="hidden" name="submissionId" value={submissionId} />
      <Textarea name="body" rows={2} required placeholder="Add a comment" />
      <ErrorText>{state.fieldErrors?.body}</ErrorText>
      <div className="flex justify-end">
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Posting…" : "Comment"}
        </Button>
      </div>
    </form>
  );
}

export function ResubmitForm({ submissionId, content }: { submissionId: string; content: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(resubmitAd, {});
  const [text, setText] = useState(content);
  const [note, setNote] = useState("");
  useToast(state);
  const err = state.fieldErrors ?? {};

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="submissionId" value={submissionId} />
      <p className="text-muted-foreground text-sm">
        Edit the copy to address the reviewer&apos;s comments, then resubmit as a new version.
      </p>
      <Textarea
        name="content"
        rows={12}
        maxLength={5000}
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="font-mono text-[12px] leading-5"
        aria-invalid={!!err.content}
      />
      <ErrorText>{err.content}</ErrorText>
      <Textarea
        name="note"
        rows={2}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note to the reviewer (optional): what you changed"
      />
      <Button type="submit" disabled={pending || text.trim() === content.trim()}>
        {pending ? "Resubmitting…" : "Resubmit for review"}
      </Button>
    </form>
  );
}
