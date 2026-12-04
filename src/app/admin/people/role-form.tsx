"use client";

import { useActionState, useState } from "react";
import { setRole, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABEL, type AppRole } from "@/lib/roles";

const ROLES = Object.keys(ROLE_LABEL) as AppRole[];

export function RoleForm({ userId, role }: { userId: string; role: AppRole }) {
  const [state, action, pending] = useActionState<FormState, FormData>(setRole, {});
  const [value, setValue] = useState<AppRole>(role);
  return (
    <form action={action} className="flex flex-col gap-1">
      <input type="hidden" name="userId" value={userId} />
      <div className="flex items-center gap-2">
        <select
          name="role"
          aria-label="Role"
          value={value}
          onChange={(e) => setValue(e.target.value as AppRole)}
          className="border-input bg-background h-8 rounded-lg border px-2 text-sm"
        >
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        <Button type="submit" size="sm" variant="outline" disabled={pending || value === role}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      {state.error && <p className="text-destructive text-xs">{state.error}</p>}
      {state.ok && !pending && value === role && <p className="text-xs text-emerald-700">Saved</p>}
    </form>
  );
}
