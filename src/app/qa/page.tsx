import Link from "next/link";
import { Suspense } from "react";
import { formatDateTime } from "@/components/badges";
import { Skeleton } from "@/components/ui/skeleton";
import { getQaTallies } from "@/lib/db/metrics";
import { listQaSamples, type QaSampleRow } from "@/lib/db/submissions";
import { CHANNEL_LABEL, PRODUCT_LABEL } from "@/lib/labels";
import { currentUser } from "@/lib/session";
import { cn } from "@/lib/utils";
import { QaForm } from "./qa-form";

export const metadata = { title: "QA sample · ClearPath Review" };

const SIMULATED_SHOWN = 5;

export default function QaPage() {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">QA sample</h1>
        <p className="text-muted-foreground text-sm leading-6">
          One in ten fast-lane approvals is picked at random for a second look by a senior reviewer
          who didn&apos;t approve it. Confirm the approval, or record a defect: something the fast
          lane let through that it shouldn&apos;t have. Defects make up the escape rate on Metrics,
          which is what tells us whether the fast lane is safe.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96 w-full rounded-xl" />}>
        <Samples />
      </Suspense>
    </div>
  );
}

async function Samples() {
  const me = await currentUser();
  const [samples, tallies] = await Promise.all([listQaSamples(), getQaTallies()]);
  const pending = samples.filter((s) => s.outcome === "pending");
  const done = samples.filter((s) => s.outcome !== "pending" && !s.submission.is_simulated);
  const simDone = samples
    .filter((s) => s.outcome !== "pending" && s.submission.is_simulated)
    .slice(0, SIMULATED_SHOWN);
  const sim = tallies.find((t) => t.simulated);
  const canComplete = me.role === "senior_reviewer";

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">
          To check <span className="text-muted-foreground font-normal">· {pending.length}</span>
        </h2>
        {pending.length === 0 ? (
          <p className="text-muted-foreground bg-background rounded-xl border px-5 py-4 text-sm">
            Nothing to check. A sample appears here when a fast-lane approval is picked.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {pending.map((s) => (
              <SampleCard key={s.id} sample={s}>
                {canComplete ? (
                  s.approval?.reviewer.id === me.id ? (
                    <p className="text-muted-foreground text-xs">
                      You approved this ad, so another senior reviewer checks it.
                    </p>
                  ) : (
                    <QaForm sampleId={s.id} />
                  )
                ) : (
                  <p className="text-muted-foreground text-xs">Waiting for a senior reviewer.</p>
                )}
              </SampleCard>
            ))}
          </ul>
        )}
      </section>

      <Checked title="Checked" samples={done} />
      {simDone.length > 0 && sim && (
        <Checked
          title="Simulated checks"
          samples={simDone}
          note={`Most recent ${simDone.length} of ${sim.confirmed + sim.defects} from the simulated history (${sim.defects} defect${sim.defects === 1 ? "" : "s"}); the totals feed the escape rate on Metrics.`}
        />
      )}
    </div>
  );
}

function Checked({
  title,
  samples,
  note,
}: {
  title: string;
  samples: QaSampleRow[];
  note?: string;
}) {
  if (samples.length === 0) return null;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-medium">
          {title} <span className="text-muted-foreground font-normal">· {samples.length}</span>
        </h2>
        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </div>
      <ul className="flex flex-col gap-3">
        {samples.map((s) => (
          <SampleCard key={s.id} sample={s}>
            <p className="text-sm">
              <span
                className={cn(
                  "font-medium",
                  s.outcome === "defect" ? "text-red-700" : "text-emerald-700",
                )}
              >
                {s.outcome === "defect" ? "Defect" : "Approval confirmed"}
              </span>
              <span className="text-muted-foreground">
                {" "}
                by {s.reviewer?.name ?? "a senior reviewer"}
                {s.completed_at && ` · ${formatDateTime(s.completed_at)}`}
              </span>
            </p>
            {s.notes && <p className="text-muted-foreground mt-1 text-sm">{s.notes}</p>}
          </SampleCard>
        ))}
      </ul>
    </section>
  );
}

function SampleCard({ sample: s, children }: { sample: QaSampleRow; children: React.ReactNode }) {
  return (
    <li className="bg-background flex flex-col gap-3 rounded-xl border px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <Link
          href={`/submissions/${s.submission.id}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {s.submission.title}
        </Link>
        <span className="text-muted-foreground flex items-center gap-2 font-mono text-xs">
          {s.submission.is_simulated && (
            <span className="rounded-full border px-2 py-0.5 font-sans text-[11px]">Simulated</span>
          )}
          {s.submission.approval_code}
        </span>
      </div>
      <p className="text-muted-foreground text-xs">
        {PRODUCT_LABEL[s.submission.product]} · {CHANNEL_LABEL[s.submission.channel]}
        {s.submission.partner && ` · ${s.submission.partner.name}`}
        {s.approval &&
          ` · approved in the fast lane by ${s.approval.reviewer.name}, ${formatDateTime(s.approval.created_at)}`}
      </p>
      <div>{children}</div>
    </li>
  );
}
