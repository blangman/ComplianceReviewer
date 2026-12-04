import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import {
  formatDate,
  formatDateTime,
  formatDue,
  LaunchBadge,
  RouteBadge,
  StatusBadge,
} from "@/components/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { getFlags, getLlmRun, type FlagRow } from "@/lib/db/prescreen";
import { getSubmission, type AuditRow, type SubmissionDetail } from "@/lib/db/submissions";
import {
  AUDIT_LABEL,
  CHANNEL_LABEL,
  DECISION_LABEL,
  PRODUCT_LABEL,
  type DecisionKind,
} from "@/lib/labels";
import { canReview } from "@/lib/roles";
import { currentUser, type SessionUser } from "@/lib/session";
import { CommentForm, DecisionForm, ResubmitForm, StartReviewButton } from "./forms";
import { HighlightedCopy, PrescreenPanel } from "./prescreen-panel";
import { VersionDiff } from "./version-diff";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function SubmissionPage({ params, searchParams }: PageProps<"/submissions/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[640px] w-full rounded-xl" />}>
      <Detail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Detail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ id }, sp, me] = await Promise.all([params, searchParams, currentUser()]);
  if (!UUID.test(id)) notFound();
  const detail = await getSubmission(id);
  if (!detail) notFound();
  const { submission: s, versions, decisions, comments, audit } = detail;
  const current = versions[0];
  const [flags, llmRun] = current
    ? await Promise.all([getFlags(current.id), getLlmRun(current.id)])
    : [[], null];
  const now = new Date();
  // Only the reviewer who has the ad open decides flags (the database checks this too).
  const canDecide =
    canReview(me.role) &&
    s.status === "in_review" &&
    s.assignee_id === me.id &&
    s.submitter_id !== me.id &&
    !(s.route === "senior" && me.role === "reviewer");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          href={canReview(me.role) ? "/queue" : "/submissions"}
          className="text-muted-foreground w-fit text-sm hover:underline"
        >
          ← {canReview(me.role) ? "Review queue" : "My submissions"}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">{s.title}</h1>
          <StatusBadge status={s.status} />
          <RouteBadge route={s.route} />
        </div>
      </div>

      {sp.created && (
        <Banner tone="info">
          Submitted. It&apos;s in the review queue, due {s.due_at ? formatDue(s.due_at) : "soon"}.
          {flags.length > 0
            ? ` The pre-screen flagged ${flags.length} possible issue${flags.length === 1 ? "" : "s"} below; a reviewer decides each one.`
            : " The pre-screen found nothing; a reviewer still reads it in full."}{" "}
          You&apos;ll see the decision and any comments here.
        </Banner>
      )}
      {s.status === "approved" && s.approval_code && (
        <Banner tone="success">
          Approved with code <span className="font-mono font-semibold">{s.approval_code}</span>. Run
          version {s.current_version} exactly as shown; any change needs a new review.
        </Banner>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          <Meta detail={detail} now={now} />

          <section className="bg-background rounded-xl border">
            <header className="flex items-center justify-between border-b px-5 py-3">
              <h2 className="text-sm font-medium">Ad copy · version {current?.version_no}</h2>
              <span className="text-muted-foreground text-xs">
                {current && `${current.author.name}, ${formatDateTime(current.created_at)}`}
              </span>
            </header>
            <HighlightedCopy content={current?.content ?? ""} flags={flags} />
          </section>

          {current && versions[1] && <VersionDiff before={versions[1]} after={current} />}

          <PrescreenPanel submission={s} flags={flags} canDecide={canDecide} llmRun={llmRun} />

          {versions.length > 1 && (
            <section className="bg-background rounded-xl border">
              <h2 className="border-b px-5 py-3 text-sm font-medium">Earlier versions</h2>
              {versions.slice(1).map((v) => (
                <details key={v.id} className="border-b px-5 py-3 last:border-b-0">
                  <summary className="cursor-pointer text-sm">
                    Version {v.version_no}{" "}
                    <span className="text-muted-foreground">
                      · {v.author.name}, {formatDateTime(v.created_at)}
                    </span>
                  </summary>
                  <pre className="text-muted-foreground mt-3 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
                    {v.content}
                  </pre>
                </details>
              ))}
            </section>
          )}

          <section className="bg-background rounded-xl border">
            <h2 className="border-b px-5 py-3 text-sm font-medium">Comments</h2>
            <div className="flex flex-col gap-4 px-5 py-4">
              {comments.length === 0 && (
                <p className="text-muted-foreground text-sm">No comments yet.</p>
              )}
              {comments.map((c) => (
                <div key={c.id} className="text-sm">
                  <div className="text-muted-foreground text-xs">
                    <span className="text-foreground font-medium">{c.author.name}</span> ·{" "}
                    {formatDateTime(c.created_at)}
                  </div>
                  <p className="mt-1 whitespace-pre-wrap">{c.body}</p>
                </div>
              ))}
              {(canReview(me.role) || s.submitter_id === me.id) && (
                <CommentForm submissionId={s.id} />
              )}
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <ActionPanel detail={detail} me={me} flags={flags} />

          {decisions.length > 0 && (
            <section className="bg-background rounded-xl border">
              <h2 className="border-b px-5 py-3 text-sm font-medium">Decisions</h2>
              <ul className="flex flex-col gap-3 px-5 py-4 text-sm">
                {decisions.map((d) => (
                  <li key={d.id}>
                    <div>
                      <span className="font-medium">{DECISION_LABEL[d.kind]}</span>{" "}
                      <span className="text-muted-foreground">
                        · v{versions.find((v) => v.id === d.version_id)?.version_no} ·{" "}
                        {d.reviewer.name}
                      </span>
                    </div>
                    {d.comment && (
                      <p className="text-muted-foreground mt-1 whitespace-pre-wrap">{d.comment}</p>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="bg-background rounded-xl border">
            <h2 className="border-b px-5 py-3 text-sm font-medium">Activity log</h2>
            <ol className="flex flex-col gap-3 px-5 py-4 text-sm">
              {audit.map((a) => (
                <li key={a.id} className="flex flex-col">
                  <span>
                    <span className="font-medium">{a.actor?.name ?? "System"}</span> {describe(a)}
                  </span>
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(a.created_at)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </div>
  );
}

function describe(a: AuditRow): string {
  const p = a.payload ?? {};
  switch (a.action) {
    case "decided": {
      // older events (before the database functions) stored the decision as `kind`
      const k = (p.decision ?? p.kind) as DecisionKind;
      const label = DECISION_LABEL[k]?.toLowerCase() ?? "decided";
      return p.approval_code ? `${label} (${p.approval_code})` : label;
    }
    case "resubmitted":
      return `resubmitted as version ${p.version_no ?? p.version}`;
    case "submitted":
      return "submitted version 1";
    case "prescreened":
      return `pre-screened: ${p.flags_kept ?? 0} flags, routed ${String(p.route ?? "").replace("_", " ")}`;
    case "flag_accepted":
      return `accepted a ${p.rule_id} flag`;
    case "flag_dismissed":
      return `dismissed a ${p.rule_id} flag: ${p.reason}`;
    case "issue_added":
      return `added an issue (${p.rule_id})`;
    case "qa_sampled":
      return "picked this approval for a senior QA check";
    case "qa_confirmed":
      return "confirmed the approval in QA";
    case "qa_defect":
      return "found a defect in QA";
    default:
      return AUDIT_LABEL[a.action] ?? a.action.replaceAll("_", " ");
  }
}

function Meta({ detail, now }: { detail: SubmissionDetail; now: Date }) {
  const s = detail.submission;
  const items: [string, React.ReactNode][] = [
    ["Product", PRODUCT_LABEL[s.product]],
    ["Channel", CHANNEL_LABEL[s.channel]],
    ["Source", s.source === "affiliate" ? `Affiliate · ${s.partner?.name ?? "—"}` : "In-house"],
    ["Submitted by", s.submitter.name],
    ["Launch", s.launch_date ? formatDate(`${s.launch_date}T12:00:00Z`) : "Not set"],
    [
      "Review due",
      <LaunchBadge key="due" dueAt={s.due_at} status={s.status} route={s.route} now={now} />,
    ],
    ["Reviewer", s.assignee?.name ?? "Unassigned"],
    ...(s.batch
      ? ([
          [
            "Batch",
            <Link key="batch" href={`/batches/${s.batch.id}`} className="hover:underline">
              {s.batch.name}
            </Link>,
          ],
        ] as [string, React.ReactNode][])
      : []),
    ["Version", `v${s.current_version}`],
  ];
  return (
    <dl className="bg-background grid grid-cols-2 gap-x-6 gap-y-3 rounded-xl border px-5 py-4 text-sm sm:grid-cols-4">
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-muted-foreground text-xs">{k}</dt>
          <dd className={typeof v === "string" ? "truncate" : undefined}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function ActionPanel({
  detail,
  me,
  flags,
}: {
  detail: SubmissionDetail;
  me: SessionUser;
  flags: FlagRow[];
}) {
  const s = detail.submission;
  const current = detail.versions[0];
  const reviewable = s.status === "submitted" || s.status === "in_review";

  if (canReview(me.role) && reviewable) {
    if (s.submitter_id === me.id) {
      return (
        <Panel title="Decision">You submitted this ad, so someone else has to review it.</Panel>
      );
    }
    if (s.route === "senior" && me.role === "reviewer") {
      return (
        <Panel title="Decision">
          Routed to the senior queue, so a senior reviewer has to decide it.
        </Panel>
      );
    }
    return (
      <section className="bg-background rounded-xl border">
        <h2 className="border-b px-5 py-3 text-sm font-medium">Decision</h2>
        <div className="flex flex-col gap-4 px-5 py-4">
          {s.status === "in_review" && s.assignee_id === me.id ? (
            <DecisionForm
              submissionId={s.id}
              versionId={current.id}
              openFlags={flags.filter((f) => f.disposition === "open").length}
              acceptedFlags={flags.filter((f) => f.disposition === "accepted").length}
              acceptedHigh={
                flags.filter((f) => f.disposition === "accepted" && f.severity === "high").length
              }
            />
          ) : (
            <StartReviewButton submissionId={s.id} assignee={s.assignee?.name ?? null} />
          )}
        </div>
      </section>
    );
  }

  if (s.status === "changes_requested" && s.submitter_id === me.id) {
    return (
      <section className="bg-background rounded-xl border border-amber-300">
        <h2 className="border-b px-5 py-3 text-sm font-medium">Resubmit with changes</h2>
        <div className="px-5 py-4">
          <ResubmitForm submissionId={s.id} content={current.content} />
        </div>
      </section>
    );
  }

  const msg: Record<string, string> = {
    submitted: "Waiting for a reviewer.",
    in_review: `In review with ${s.assignee?.name ?? "a reviewer"}.`,
    changes_requested: `Waiting for ${s.submitter.name} to resubmit.`,
    approved: "Approved. No further action.",
    rejected: "Rejected. Submit a new ad if you want to try a different approach.",
  };
  return <Panel title="Status">{msg[s.status]}</Panel>;
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-background rounded-xl border">
      <h2 className="border-b px-5 py-3 text-sm font-medium">{title}</h2>
      <p className="text-muted-foreground px-5 py-4 text-sm">{children}</p>
    </section>
  );
}

function Banner({ tone, children }: { tone: "info" | "success"; children: React.ReactNode }) {
  const cls =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
      : "border-sky-200 bg-sky-50 text-sky-900";
  return <p className={`rounded-lg border px-4 py-3 text-sm ${cls}`}>{children}</p>;
}
