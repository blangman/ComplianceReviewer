import { switchPersona } from "@/app/actions";
import { PERSONAS, ROLE_LABEL } from "@/lib/personas";

const steps = [
  [
    "Submit",
    "Structured intake: product, channel, source, partner and launch date. Incomplete ads can't get in.",
  ],
  [
    "Pre-screen",
    "Rules, then Claude, flag likely issues with the exact quote, the rule, its citation and a fix.",
  ],
  ["Route", "A risk score sends each ad to the fast lane, standard or senior queue."],
  ["Decide", "Reviewers approve, request changes or reject. Every step lands in the activity log."],
];

export default function Home() {
  return (
    <div className="flex flex-col gap-12 py-6">
      <header className="flex max-w-2xl flex-col gap-3">
        <p className="text-muted-foreground font-mono text-xs tracking-wide uppercase">
          ClearPath Financial · Marketing compliance
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">ClearPath Review</h1>
        <p className="text-muted-foreground text-lg leading-8">
          Replaces the spreadsheet and the email threads: structured intake, an AI pre-screen that
          points at the exact words, risk-based routing, and a full audit trail.{" "}
          <span className="text-foreground">The AI flags; reviewers decide.</span>
        </p>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Pick a demo persona</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PERSONAS.map((p) => (
            <form key={p.id} action={switchPersona}>
              <input type="hidden" name="personaId" value={p.id} />
              <button
                type="submit"
                className="bg-background hover:border-foreground/30 flex h-full w-full flex-col items-start gap-1 rounded-xl border p-4 text-left transition-colors"
              >
                <span className="text-muted-foreground font-mono text-[11px] uppercase">
                  {ROLE_LABEL[p.role]}
                </span>
                <span className="font-medium">{p.name}</span>
                <span className="text-muted-foreground text-xs">{p.blurb}</span>
              </button>
            </form>
          ))}
        </div>
      </section>

      <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map(([title, body], i) => (
          <li key={title} className="bg-background rounded-xl border p-5">
            <p className="text-muted-foreground font-mono text-xs">0{i + 1}</p>
            <h3 className="mt-1 font-medium">{title}</h3>
            <p className="text-muted-foreground mt-2 text-sm leading-6">{body}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}
