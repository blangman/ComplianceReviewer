"use client";

import { useRef, useTransition } from "react";
import { switchPersona } from "@/app/actions";
import { PERSONAS, ROLE_LABEL } from "@/lib/personas";

export function PersonaSelect({ currentId }: { currentId: string }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [pending, start] = useTransition();
  return (
    <form ref={formRef} action={switchPersona} className="flex items-center gap-2">
      <label htmlFor="persona" className="text-muted-foreground text-xs">
        Viewing as
      </label>
      <select
        id="persona"
        name="personaId"
        defaultValue={currentId}
        disabled={pending}
        onChange={() => start(() => formRef.current?.requestSubmit())}
        className="border-input bg-background h-8 rounded-lg border px-2 text-sm"
      >
        {PERSONAS.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} · {ROLE_LABEL[p.role]}
          </option>
        ))}
      </select>
    </form>
  );
}
