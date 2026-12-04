"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { setFlag, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Accept / Dismiss (with a reason) / Undo for one flag. The database logs each change. */
export function FlagActions({
  submissionId,
  flagId,
  disposition,
}: {
  submissionId: string;
  flagId: string;
  disposition: "open" | "accepted" | "dismissed";
}) {
  const [state, action, pending] = useActionState<FormState, FormData>(setFlag, {});
  const [dismissing, setDismissing] = useState(false);
  const [reason, setReason] = useState("");
  useEffect(() => {
    if (state.error) toast.error(state.error);
    else if (state.fieldErrors && !state.fieldErrors.reason) {
      toast.error("Couldn't update the flag. Reload and try again.");
    }
  }, [state]);

  // Close the reason box once the dismissal is saved (adjusting state during render).
  const [seen, setSeen] = useState(state);
  if (seen !== state) {
    setSeen(state);
    if (state.ok) setDismissing(false);
  }

  const hidden = (
    <>
      <input type="hidden" name="submissionId" value={submissionId} />
      <input type="hidden" name="flagId" value={flagId} />
    </>
  );

  if (disposition !== "open") {
    return (
      <form action={action}>
        {hidden}
        <input type="hidden" name="disposition" value="open" />
        <Button type="submit" variant="ghost" size="sm" disabled={pending} className="h-7 text-xs">
          Undo
        </Button>
      </form>
    );
  }

  if (dismissing) {
    return (
      <form action={action} className="flex w-full flex-col gap-2">
        {hidden}
        <input type="hidden" name="disposition" value="dismissed" />
        <Input
          name="reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why isn't this an issue? (logged)"
          aria-label="Reason for dismissing"
          aria-invalid={!!state.fieldErrors?.reason}
          autoFocus
          className="h-8 text-sm"
        />
        {state.fieldErrors?.reason && (
          <p className="text-xs text-red-700">{state.fieldErrors.reason}</p>
        )}
        <div className="flex gap-2">
          <Button type="submit" size="sm" variant="outline" disabled={pending} className="h-7">
            {pending ? "Saving…" : "Dismiss flag"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7"
            onClick={() => setDismissing(false)}
          >
            Cancel
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex gap-2">
      <form action={action}>
        {hidden}
        <input type="hidden" name="disposition" value="accepted" />
        <Button type="submit" size="sm" disabled={pending} className="h-7">
          Accept
        </Button>
      </form>
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="h-7"
        onClick={() => setDismissing(true)}
      >
        Dismiss
      </Button>
    </div>
  );
}
