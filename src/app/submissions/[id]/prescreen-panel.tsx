import { ROUTE_LABEL } from "@/lib/labels";
import type { FlagRow, LlmRunRow } from "@/lib/db/prescreen";
import type { SubmissionRow } from "@/lib/db/submissions";
import { highlightSegments } from "@/lib/prescreen/highlight";
import type { Severity } from "@/lib/prescreen/types";
import { cn } from "@/lib/utils";
import { FlagActions } from "./flag-actions";

const MARK: Record<Severity, string> = {
  high: "bg-red-100 decoration-red-500 dark:bg-red-950/60",
  medium: "bg-amber-100 decoration-amber-500 dark:bg-amber-950/60",
  low: "bg-slate-200 decoration-slate-500 dark:bg-slate-800",
};
const SEVERITY_BADGE: Record<Severity, string> = {
  high: "border-red-200 bg-red-50 text-red-800",
  medium: "border-amber-200 bg-amber-50 text-amber-900",
  low: "border-slate-200 bg-slate-50 text-slate-700",
};
const SEVERITY_LABEL: Record<Severity, string> = { high: "High", medium: "Medium", low: "Low" };

/** The ad copy with every quoted span highlighted and linked to its flag. */
export function HighlightedCopy({ content, flags }: { content: string; flags: FlagRow[] }) {
  const live = flags.filter((f) => f.disposition !== "dismissed");
  const segments = highlightSegments(
    content,
    live.map((f) => ({ key: f.id, quote: f.quote, severity: f.severity })),
  );
  return (
    <pre className="px-5 py-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
      {segments.map((s, i) =>
        s.severity ? (
          <a
            key={i}
            href={`#flag-${s.flags[0]}`}
            className={cn("rounded-sm underline decoration-2 underline-offset-4", MARK[s.severity])}
            title={s.flags
              .map((id) => flags.find((f) => f.id === id)?.rule?.title)
              .filter(Boolean)
              .join(" · ")}
          >
            {s.text}
          </a>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </pre>
  );
}

export function PrescreenPanel({
  submission: s,
  flags,
  canDecide,
  llmRun,
}: {
  submission: SubmissionRow;
  flags: FlagRow[];
  canDecide: boolean;
  llmRun: LlmRunRow | null;
}) {
  if (!s.route) {
    return (
      <section className="bg-background rounded-xl border">
        <h2 className="border-b px-5 py-3 text-sm font-medium">Pre-screen</h2>
        <p className="text-muted-foreground px-5 py-4 text-sm">
          Not pre-screened. This ad was submitted before the rules engine was switched on, so a
          reviewer checks it from scratch.
        </p>
      </section>
    );
  }
  const found = flags.filter((f) => f.kind === "present");
  const missing = flags.filter((f) => f.kind === "missing");
  const open = flags.filter((f) => f.disposition === "open").length;

  return (
    <section className="bg-background rounded-xl border" aria-labelledby="prescreen-h">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3">
        <h2 id="prescreen-h" className="text-sm font-medium">
          Pre-screen{" "}
          <span className="text-muted-foreground font-normal">
            ·{" "}
            {flags.length === 0
              ? "no flags"
              : `${flags.length} flag${flags.length === 1 ? "" : "s"}`}
            {canDecide && open > 0 && ` · ${open} to decide`}
          </span>
        </h2>
        <span className="text-muted-foreground text-xs">
          Rules engine{s.llm_status === "ok" ? " + Claude" : ""} · AI flags, you decide
        </span>
      </header>

      <div className="flex flex-col gap-5 px-5 py-4">
        {s.llm_status !== "ok" && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            {s.llm_status === "skipped" && !llmRun
              ? "Only the rules engine checked this ad (it was pre-screened before the Claude check was switched on)."
              : `The Claude check didn't run${llmRun?.error ? ` (${claudeReason(llmRun.error)})` : ""}, so only the rules engine checked this ad.`}{" "}
            Judgment calls such as reworded claims and implied promises are yours, and the ad
            can&apos;t take the fast lane.
          </p>
        )}
        {flags.length === 0 && (
          <p className="text-muted-foreground text-sm">
            {s.llm_status === "ok"
              ? "Neither the rules engine nor Claude found anything. Both can miss things, so read the ad in full."
              : "The rules engine found nothing. It checks wording and required elements, not judgment calls, so read the ad in full."}
          </p>
        )}
        {found.length > 0 && (
          <FlagGroup
            title="Found in the ad"
            flags={found}
            submissionId={s.id}
            canDecide={canDecide}
          />
        )}
        {missing.length > 0 && (
          <FlagGroup
            title="Missing from the ad"
            flags={missing}
            submissionId={s.id}
            canDecide={canDecide}
          />
        )}
        <Routing submission={s} />
      </div>
    </section>
  );
}

function FlagGroup({
  title,
  flags,
  submissionId,
  canDecide,
}: {
  title: string;
  flags: FlagRow[];
  submissionId: string;
  canDecide: boolean;
}) {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{title}</h3>
      <ul className="flex flex-col gap-2">
        {flags.map((f) => (
          <li
            key={f.id}
            id={`flag-${f.id}`}
            className={cn(
              "scroll-mt-24 rounded-lg border px-4 py-3 text-sm target:ring-2 target:ring-sky-400",
              f.disposition === "dismissed" && "opacity-60",
            )}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[11px] font-medium",
                  SEVERITY_BADGE[f.severity],
                )}
              >
                {SEVERITY_LABEL[f.severity]}
              </span>
              <span className="font-medium">{f.rule?.title ?? "Other issue"}</span>
              <span className="text-muted-foreground font-mono text-[11px]">{f.rule_id}</span>
              {f.disposition !== "open" && (
                <span
                  className={cn(
                    "ml-auto text-xs font-medium",
                    f.disposition === "accepted" ? "text-red-700" : "text-muted-foreground",
                  )}
                >
                  {f.disposition === "accepted" ? "Accepted: needs a fix" : "Dismissed"}
                </span>
              )}
            </div>

            {f.kind === "missing" ? (
              <p className="mt-2">
                <span className="text-muted-foreground">Missing: </span>
                <span className="font-medium">{f.missing_element}</span>
                {f.quote && (
                  <span className="text-muted-foreground">
                    {" "}
                    · required because of{" "}
                    <q className="text-foreground font-mono text-xs">{f.quote}</q>
                  </span>
                )}
              </p>
            ) : (
              <blockquote className="mt-2 border-l-2 pl-3 font-mono text-xs">{f.quote}</blockquote>
            )}

            <p className="text-muted-foreground mt-2">{f.explanation}</p>
            {f.suggested_fix && (
              <p className="mt-1">
                <span className="text-muted-foreground">Suggested fix: </span>
                {f.suggested_fix}
              </p>
            )}
            {f.disposition === "dismissed" && f.dismiss_reason && (
              <p className="text-muted-foreground mt-1 italic">Dismissed: {f.dismiss_reason}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground text-xs">
                {f.rule?.citation}
                {f.layer === "det" && " · rules engine"}
                {f.layer === "llm" &&
                  ` · Claude${f.confidence !== null ? `, ${Math.round(Number(f.confidence) * 100)}% confident` : ""}`}
                {f.layer === "human" && " · added by a reviewer"}
                {f.verification === "absence_confirmed" && " · absence confirmed"}
              </span>
              {canDecide && (
                <FlagActions
                  submissionId={submissionId}
                  flagId={f.id}
                  disposition={f.disposition}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A short, reviewer-facing reason for a failed Claude run (no request ids or raw API text). */
function claudeReason(error: string): string {
  if (/credit balance/i.test(error)) return "the AI account is out of credit";
  if (/hourly/i.test(error)) return "the hourly AI limit was reached";
  if (/timed out/i.test(error)) return "it timed out";
  if (/key/i.test(error)) return "the AI service isn't configured";
  return "the AI service returned an error";
}

function Routing({ submission: s }: { submission: SubmissionRow }) {
  const breakdown = s.risk_breakdown ?? [];
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">
        <span className="font-medium">Why the {ROUTE_LABEL[s.route!].toLowerCase()} queue</span>
        <span className="text-muted-foreground"> · risk score {s.risk_score ?? "—"} of 100</span>
      </summary>
      <div className="mt-2 flex flex-col gap-2">
        <table className="w-full max-w-md text-left text-xs">
          <tbody>
            {breakdown.map((b) => (
              <tr key={b.factor + b.label} className="border-t first:border-t-0">
                <td className="py-1">{b.label}</td>
                <td className="py-1 text-right tabular-nums">
                  {b.points > 0 ? `+${b.points}` : b.points}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-muted-foreground text-xs">
          60 or more goes to the senior queue, 25–59 to standard, under 25 to the fast lane. Any
          high-severity flag forces the senior queue.
          {s.llm_status !== "ok" &&
            " The Claude check hasn't run on this ad, so it can't take the fast lane: a serious issue could be unflagged."}
        </p>
      </div>
    </details>
  );
}
