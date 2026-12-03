"use client";

import { useActionState, useState } from "react";
import { submitAd, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { computeDueAt } from "@/lib/dates";
import { CHANNEL_LABEL, PRODUCT_LABEL, SOURCE_LABEL } from "@/lib/labels";
import { CHANNELS, PRODUCTS, SOURCES, type Source } from "@/lib/prescreen/types";

const MAX = 5000;
const selectCls = "border-input bg-background h-9 w-full rounded-lg border px-2.5 text-sm";

export function SubmitForm({ partners }: { partners: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitAd, {});
  const [source, setSource] = useState<Source>("in_house");
  const [launch, setLaunch] = useState("");
  const [content, setContent] = useState("");
  const [title, setTitle] = useState("");
  const [product, setProduct] = useState("");
  const [channel, setChannel] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const err = state.fieldErrors ?? {};

  const dueLabel = launch
    ? computeDueAt(launch, new Date()).toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        timeZone: "America/New_York",
      }) + " ET"
    : null;
  const today = new Date().toISOString().slice(0, 10);

  return (
    <form action={action} className="bg-background flex flex-col gap-5 rounded-xl border p-6">
      <Field label="Title" name="title" error={err.title}>
        <Input
          id="title"
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Spring debt-consolidation email"
          aria-invalid={!!err.title}
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-3">
        <Field label="Product" name="product" error={err.product}>
          <select
            id="product"
            name="product"
            value={product}
            onChange={(e) => setProduct(e.target.value)}
            className={selectCls}
          >
            <option value="" disabled>
              Choose…
            </option>
            {PRODUCTS.map((p) => (
              <option key={p} value={p}>
                {PRODUCT_LABEL[p]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Channel" name="channel" error={err.channel}>
          <select
            id="channel"
            name="channel"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
            className={selectCls}
          >
            <option value="" disabled>
              Choose…
            </option>
            {CHANNELS.map((c) => (
              <option key={c} value={c}>
                {CHANNEL_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Source" name="source" error={err.source}>
          <select
            id="source"
            name="source"
            value={source}
            onChange={(e) => setSource(e.target.value as Source)}
            className={selectCls}
          >
            {SOURCES.map((s) => (
              <option key={s} value={s}>
                {SOURCE_LABEL[s]}
              </option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        {source === "affiliate" ? (
          <Field label="Affiliate partner" name="partnerId" error={err.partnerId}>
            <select
              id="partnerId"
              name="partnerId"
              value={partnerId}
              onChange={(e) => setPartnerId(e.target.value)}
              className={selectCls}
            >
              <option value="" disabled>
                Choose a partner…
              </option>
              {partners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
        ) : (
          <input type="hidden" name="partnerId" value="" />
        )}
        <Field
          label="Launch date"
          name="launchDate"
          error={err.launchDate}
          hint={
            dueLabel
              ? `Review due ${dueLabel}, the business day before launch`
              : "Reviews are due by 5 PM ET the business day before launch"
          }
        >
          <Input
            id="launchDate"
            name="launchDate"
            type="date"
            required
            min={today}
            value={launch}
            onChange={(e) => setLaunch(e.target.value)}
          />
        </Field>
      </div>

      <Field
        label="Ad copy"
        name="content"
        error={err.content}
        hint={`${content.length.toLocaleString()} / ${MAX.toLocaleString()} characters`}
      >
        <Textarea
          id="content"
          name="content"
          rows={12}
          maxLength={MAX}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={"Subject: …\n\nBody copy, disclosures, footer…"}
          className="font-mono text-[13px] leading-6"
          aria-invalid={!!err.content}
        />
      </Field>

      {state.error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Submitting…" : "Submit for review"}
        </Button>
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  error,
  hint,
  children,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={name}>{label}</Label>
      {children}
      {error ? (
        <p className="text-xs text-red-700">{error}</p>
      ) : hint ? (
        <p className="text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  );
}
