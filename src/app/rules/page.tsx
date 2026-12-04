import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getRuleRows } from "@/lib/db/prescreen";
import { CHANNEL_LABEL, PRODUCT_LABEL, SOURCE_LABEL } from "@/lib/labels";
import { RULES_VERSION } from "@/lib/prescreen/deterministic";
import { PRODUCT_SHEET_EFFECTIVE } from "@/lib/prescreen/products";
import { RULE_CATALOG } from "@/lib/prescreen/rule-catalog";
import { RULE_TEXT, type DetectionLayer } from "@/lib/prescreen/rule-text";
import type { Severity } from "@/lib/prescreen/types";
import { currentUser } from "@/lib/session";
import { cn } from "@/lib/utils";

export const metadata = { title: "Rules · ClearPath Review" };

const GROUPS: { prefix: string; title: string }[] = [
  { prefix: "REGZ-", title: "Truth in Lending (Regulation Z)" },
  { prefix: "UDAAP-", title: "Unfair, deceptive or abusive practices" },
  { prefix: "FCRA-", title: "Fair credit reporting" },
  { prefix: "REGB-", title: "Equal credit opportunity (Regulation B)" },
  { prefix: "MTG-", title: "Mortgage" },
  { prefix: "AFF-", title: "Affiliates" },
  { prefix: "EMAIL-", title: "Channels" },
  { prefix: "SMS-", title: "Channels" },
  { prefix: "SOCIAL-", title: "Channels" },
  { prefix: "INTEGRITY-", title: "Review integrity" },
];

const LAYER_LABEL: Record<DetectionLayer, string> = {
  det: "Rules engine",
  both: "Rules engine + Claude",
  llm: "Claude only",
};
const SEVERITY_STYLE: Record<Severity, string> = {
  high: "border-red-200 bg-red-50 text-red-800",
  medium: "border-amber-200 bg-amber-50 text-amber-900",
  low: "border-slate-200 bg-slate-50 text-slate-700",
};
const KIND_LABEL = {
  present: "Words in the ad",
  missing: "Missing element",
  anchored_missing: "Trigger needs a disclosure",
} as const;

export default function RulesPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Rules</h1>
        <p className="text-muted-foreground text-sm leading-6">
          Every rule the pre-screen checks, with its severity, citation and the fix reviewers
          suggest. The rules engine runs on every submission, then Claude reads the ad against the
          same rules for reworded claims and judgment calls; it can add flags, never remove them.
          Built from public federal sources for a fictional lender:{" "}
          <strong className="text-foreground">not legal advice</strong>, and state law adds more.
        </p>
        <p className="text-muted-foreground text-xs">
          Rules engine {RULES_VERSION} · product sheet effective {PRODUCT_SHEET_EFFECTIVE} · Read
          only. Editing rules with approval and an automatic eval run is on the roadmap.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[900px] w-full rounded-xl" />}>
        <RuleList />
      </Suspense>
    </div>
  );
}

const scope = <T extends string>(v: T[] | "all", label: Record<T, string>) =>
  v === "all" ? "All" : v.map((x) => label[x]).join(", ");

async function RuleList() {
  await currentUser();
  const stored = new Map((await getRuleRows()).map((r) => [r.id, r]));
  const titles = [...new Set(GROUPS.map((g) => g.title))];
  return (
    <div className="flex flex-col gap-8">
      {titles.map((title) => {
        const prefixes = GROUPS.filter((g) => g.title === title).map((g) => g.prefix);
        const rules = RULE_CATALOG.filter((r) => prefixes.some((p) => r.id.startsWith(p)));
        return (
          <section key={title} className="flex flex-col gap-3">
            <h2 className="text-sm font-medium">{title}</h2>
            <ul className="grid gap-3 lg:grid-cols-2">
              {rules.map((r) => {
                const text = RULE_TEXT[r.id];
                const row = stored.get(r.id);
                return (
                  <li
                    key={r.id}
                    id={r.id}
                    className="bg-background flex scroll-mt-24 flex-col gap-2 rounded-xl border px-5 py-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
                          SEVERITY_STYLE[r.severity],
                        )}
                      >
                        {r.severity}
                      </span>
                      <span className="font-medium">{r.title}</span>
                    </div>
                    <div className="text-muted-foreground font-mono text-[11px]">{r.id}</div>
                    <p>{text.guidance}</p>
                    <p>
                      <span className="text-muted-foreground">Suggested fix: </span>
                      {text.fix}
                    </p>
                    <dl className="text-muted-foreground mt-1 grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      <dt>Checked by</dt>
                      <dd className="text-foreground">{LAYER_LABEL[text.layer]}</dd>
                      <dt>Flags</dt>
                      <dd className="text-foreground">{KIND_LABEL[r.flagKind]}</dd>
                      <dt>Applies to</dt>
                      <dd className="text-foreground">
                        {scope(r.products, PRODUCT_LABEL)}
                        {r.channels !== "all" && ` · ${scope(r.channels, CHANNEL_LABEL)}`}
                        {r.sources !== "all" && ` · ${scope(r.sources, SOURCE_LABEL)} only`}
                      </dd>
                      <dt>Citation</dt>
                      <dd className="text-foreground">{r.citation}</dd>
                      <dt>Version</dt>
                      <dd className="text-foreground">
                        {row
                          ? `v${row.version} · updated ${new Date(row.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })}${row.enabled ? "" : " · disabled"}`
                          : "—"}
                      </dd>
                    </dl>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
