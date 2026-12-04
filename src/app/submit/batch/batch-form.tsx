"use client";

import { useActionState, useRef, useState } from "react";
import { submitBatch, type FormState } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { adsFromCsv, MAX_BATCH, type BatchAdDraft } from "@/lib/batch";
import { computeDueAt } from "@/lib/dates";
import { CHANNEL_LABEL, PRODUCT_LABEL, SOURCE_LABEL } from "@/lib/labels";
import { CHANNELS, PRODUCTS, SOURCES, type Channel, type Source } from "@/lib/prescreen/types";

const MAX = 5000;
const selectCls = "border-input bg-background h-9 w-full rounded-lg border px-2.5 text-sm";
const TEMPLATE =
  "title,channel,content\n" +
  '"Spring email","Email","Subject: Spring cleaning for your budget\n\nBody copy, disclosures, footer…"\n' +
  '"Spring SMS","SMS","ClearPath: … Reply STOP to opt out."\n';

type Row = BatchAdDraft & { key: number };
const blank = (key: number): Row => ({ key, title: "", channel: "", content: "" });
const isEmpty = (r: Row) => !r.title.trim() && !r.channel && !r.content.trim();

export function BatchForm({ partners }: { partners: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<FormState, FormData>(submitBatch, {});
  const nextKey = useRef(2);
  const [name, setName] = useState("");
  const [product, setProduct] = useState("");
  const [source, setSource] = useState<Source>("in_house");
  const [partnerId, setPartnerId] = useState("");
  const [launch, setLaunch] = useState("");
  const [rows, setRows] = useState<Row[]>([blank(0), blank(1)]);
  const [importMsgs, setImportMsgs] = useState<string[]>([]);
  // Errors are from the last submit; hide each one once its field is edited, and all per-ad
  // errors once ads are added, removed or imported (their numbers would no longer match).
  const [seen, setSeen] = useState(state);
  const [edited, setEdited] = useState<Set<string>>(new Set());
  if (seen !== state) {
    setSeen(state);
    setEdited(new Set());
  }
  const touch = (...keys: string[]) => setEdited((e) => new Set([...e, ...keys]));
  const err = Object.fromEntries(
    Object.entries(state.fieldErrors ?? {}).filter(
      ([k]) => !edited.has(k) && !(k.startsWith("ads") && edited.has("ads*")),
    ),
  );

  const update = (key: number, patch: Partial<BatchAdDraft>) => {
    const i = rows.findIndex((r) => r.key === key);
    touch(...Object.keys(patch).map((f) => `ads.${i}.${f}`), "ads");
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  };
  const add = () => {
    touch("ads*");
    setRows((rs) => [...rs, blank(nextKey.current++)]);
  };
  const remove = (key: number) => {
    touch("ads*");
    setRows((rs) => rs.filter((r) => r.key !== key));
  };

  async function importCsv(file: File) {
    const { ads, errors } = adsFromCsv(await file.text());
    if (ads.length === 0) {
      setImportMsgs(errors);
      return;
    }
    // Imported ads replace blank rows and follow any ads already filled in.
    const kept = rows.filter((r) => !isEmpty(r));
    const room = MAX_BATCH - kept.length;
    const added = ads.slice(0, room).map((a) => ({ ...a, key: nextKey.current++ }));
    const msgs = [
      `Loaded ${added.length} ${added.length === 1 ? "ad" : "ads"} from ${file.name}.`,
      ...errors,
    ];
    if (ads.length > room) msgs.push(`${ads.length - room} didn't fit (${MAX_BATCH} ads max).`);
    setImportMsgs(msgs);
    touch("ads*");
    setRows([...kept, ...added]);
  }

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
  const payload = JSON.stringify(
    rows.map(({ title, channel, content }) => ({ title, channel, content })),
  );

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="ads" value={payload} />

      <section className="bg-background flex flex-col gap-5 rounded-xl border p-6">
        <div>
          <h2 className="text-sm font-medium">Shared details</h2>
          <p className="text-muted-foreground text-xs">Apply to every ad in this batch.</p>
        </div>
        <Field label="Batch name" name="name" error={err.name}>
          <Input
            id="name"
            name="name"
            value={name}
            onChange={(e) => (touch("name"), setName(e.target.value))}
            placeholder="e.g. Spring debt-consolidation campaign"
            aria-invalid={!!err.name}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Product" name="product" error={err.product}>
            <select
              id="product"
              name="product"
              value={product}
              onChange={(e) => (touch("product"), setProduct(e.target.value))}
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
          <Field label="Source" name="source" error={err.source}>
            <select
              id="source"
              name="source"
              value={source}
              onChange={(e) => (touch("source", "partnerId"), setSource(e.target.value as Source))}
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
                onChange={(e) => (touch("partnerId"), setPartnerId(e.target.value))}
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
                ? `Reviews due ${dueLabel}, the business day before launch`
                : "Reviews are due by 5 PM ET the business day before launch"
            }
          >
            <Input
              id="launchDate"
              name="launchDate"
              type="date"
              min={today}
              value={launch}
              onChange={(e) => (touch("launchDate"), setLaunch(e.target.value))}
              aria-invalid={!!err.launchDate}
            />
          </Field>
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium">
              Ads <span className="text-muted-foreground font-normal">· {rows.length}</span>
            </h2>
            <p className="text-muted-foreground text-xs">
              Each ad is reviewed and decided on its own. Up to {MAX_BATCH} per batch.
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm">
            <a
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`}
              download="clearpath-batch-template.csv"
              className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
            >
              CSV template
            </a>
            <label className="border-input hover:bg-muted inline-flex h-8 cursor-pointer items-center rounded-lg border px-3">
              Import CSV
              <input
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                aria-label="Import ads from a CSV file"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void importCsv(f);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>

        {importMsgs.length > 0 && (
          <ul className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-sm text-sky-900">
            {importMsgs.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        {err.ads && <p className="text-xs text-red-700">{err.ads}</p>}

        {rows.map((r, i) => (
          <AdCard
            key={r.key}
            n={i + 1}
            row={r}
            errors={{
              title: err[`ads.${i}.title`],
              channel: err[`ads.${i}.channel`],
              content: err[`ads.${i}.content`],
            }}
            onChange={(patch) => update(r.key, patch)}
            onRemove={rows.length > 1 ? () => remove(r.key) : undefined}
          />
        ))}

        <Button
          type="button"
          variant="outline"
          onClick={add}
          disabled={rows.length >= MAX_BATCH}
          className="self-start"
        >
          + Add another ad
        </Button>
      </section>

      {state.error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}

      <div className="flex items-center justify-end gap-3">
        <span className="text-muted-foreground text-sm">
          All {rows.length} go in together, or none do.
        </span>
        <Button type="submit" size="lg" disabled={pending}>
          {pending
            ? "Submitting…"
            : `Submit ${rows.length} ${rows.length === 1 ? "ad" : "ads"} for review`}
        </Button>
      </div>
    </form>
  );
}

function AdCard({
  n,
  row,
  errors,
  onChange,
  onRemove,
}: {
  n: number;
  row: Row;
  errors: { title?: string; channel?: string; content?: string };
  onChange: (patch: Partial<BatchAdDraft>) => void;
  onRemove?: () => void;
}) {
  const id = (f: string) => `ad-${row.key}-${f}`;
  return (
    <fieldset className="bg-background flex flex-col gap-4 rounded-xl border p-5">
      <div className="flex items-center justify-between">
        <legend className="text-sm font-medium">Ad {n}</legend>
        {onRemove && (
          <button
            type="button"
            onClick={onRemove}
            className="text-muted-foreground hover:text-foreground text-xs"
            aria-label={`Remove ad ${n}`}
          >
            Remove
          </button>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <Field label="Title" name={id("title")} error={errors.title}>
          <Input
            id={id("title")}
            value={row.title}
            onChange={(e) => onChange({ title: e.target.value })}
            aria-invalid={!!errors.title}
          />
        </Field>
        <Field label="Channel" name={id("channel")} error={errors.channel}>
          <select
            id={id("channel")}
            value={row.channel}
            onChange={(e) => onChange({ channel: e.target.value as Channel })}
            className={selectCls}
            aria-invalid={!!errors.channel}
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
      </div>
      <Field
        label="Ad copy"
        name={id("content")}
        error={errors.content}
        hint={`${row.content.length.toLocaleString()} / ${MAX.toLocaleString()} characters`}
      >
        <Textarea
          id={id("content")}
          rows={6}
          maxLength={MAX}
          value={row.content}
          onChange={(e) => onChange({ content: e.target.value })}
          placeholder={"Final copy exactly as it will run, including disclosures and footer"}
          className="font-mono text-[13px] leading-6"
          aria-invalid={!!errors.content}
        />
      </Field>
    </fieldset>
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
