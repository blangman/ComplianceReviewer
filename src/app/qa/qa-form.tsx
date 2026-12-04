"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { completeQa, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Confirm the approval or record a defect (notes required). The database logs it. */
export function QaForm({ sampleId }: { sampleId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(completeQa, {});
  const [notes, setNotes] = useState("");
  useEffect(() => {
    if (state.error) toast.error(state.error);
    else if (state.ok && state.message) toast.success(state.message);
  }, [state]);

  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="sampleId" value={sampleId} />
      <Textarea
        name="notes"
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (required for a defect: what should the review have caught?)"
        aria-label="QA notes"
        aria-invalid={!!state.fieldErrors?.notes}
        rows={2}
        className="text-sm"
      />
      {state.fieldErrors?.notes && (
        <p className="text-xs text-red-700">{state.fieldErrors.notes}</p>
      )}
      <div className="flex gap-2">
        <Button type="submit" name="outcome" value="confirmed" size="sm" disabled={pending}>
          Confirm approval
        </Button>
        <Button
          type="submit"
          name="outcome"
          value="defect"
          size="sm"
          variant="outline"
          disabled={pending}
          className="border-red-200 text-red-800 hover:bg-red-50"
        >
          Record defect
        </Button>
      </div>
    </form>
  );
}
