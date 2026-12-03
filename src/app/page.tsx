// Placeholder landing page for the first deploy. Replaced in L1 by the role switcher + queue.
const steps = [
  {
    title: "Submit",
    body: "Marketers and affiliates submit ads with product, channel and launch date. Incomplete submissions can't get in.",
  },
  {
    title: "Pre-screen",
    body: "Deterministic rules, then Claude, flag likely issues with the exact quote, the rule, its citation and a suggested fix.",
  },
  {
    title: "Route",
    body: "A risk score built from the flags, product, channel and source sends each ad to the fast lane, standard or senior queue.",
  },
  {
    title: "Decide",
    body: "Reviewers accept or dismiss each flag and approve, request changes or reject. Every step lands in the activity log.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-12 px-6 py-20">
      <header className="flex flex-col gap-4">
        <p className="font-mono text-sm tracking-wide text-zinc-500 uppercase">
          ClearPath Financial
        </p>
        <h1 className="text-4xl font-semibold tracking-tight">ClearPath Review</h1>
        <p className="max-w-2xl text-lg leading-8 text-zinc-600 dark:text-zinc-400">
          Marketing compliance review that replaces spreadsheets and email threads: structured
          intake, an AI pre-screen that points at the exact words, risk-based routing, and a full
          audit trail. The AI flags; reviewers decide.
        </p>
      </header>
      <ol className="grid gap-4 sm:grid-cols-2">
        {steps.map((s, i) => (
          <li key={s.title} className="rounded-lg border border-zinc-200 p-5 dark:border-zinc-800">
            <p className="font-mono text-xs text-zinc-500">0{i + 1}</p>
            <h2 className="mt-1 text-lg font-medium">{s.title}</h2>
            <p className="mt-2 text-sm leading-6 text-zinc-600 dark:text-zinc-400">{s.body}</p>
          </li>
        ))}
      </ol>
      <p className="text-sm text-zinc-500">
        Demo in progress. ClearPath Financial is fictional, and nothing here is legal advice.
      </p>
    </main>
  );
}
