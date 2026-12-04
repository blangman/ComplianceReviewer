import type { VersionRow } from "@/lib/db/submissions";
import { diffWords } from "@/lib/workflow/diff";

/** What changed from the previous version, word by word, so a later round checks only the edits. */
export function VersionDiff({ before, after }: { before: VersionRow; after: VersionRow }) {
  const { segments, added, removed } = diffWords(before.content, after.content);
  return (
    <section className="bg-background rounded-xl border" aria-labelledby="diff-h">
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3">
        <h2 id="diff-h" className="text-sm font-medium">
          Changes from version {before.version_no}
        </h2>
        <span className="text-muted-foreground text-xs">
          {added === 0 && removed === 0 ? (
            "No word changes"
          ) : (
            <>
              <span className="text-emerald-700">+{added}</span> ·{" "}
              <span className="text-red-700">−{removed}</span> words
            </>
          )}
        </span>
      </header>
      <pre className="px-5 py-4 font-mono text-[13px] leading-6 break-words whitespace-pre-wrap">
        {segments.map((s, i) =>
          s.type === "added" ? (
            <ins
              key={i}
              className="rounded-sm bg-emerald-100 text-emerald-950 no-underline dark:bg-emerald-950/60 dark:text-emerald-100"
            >
              {s.text}
            </ins>
          ) : s.type === "removed" ? (
            <del
              key={i}
              className="rounded-sm bg-red-100 text-red-900 decoration-red-500 dark:bg-red-950/60 dark:text-red-200"
            >
              {s.text}
            </del>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </pre>
      <p className="text-muted-foreground border-t px-5 py-2 text-xs">
        <span className="rounded-sm bg-emerald-100 px-1 text-emerald-950">Added</span>{" "}
        <del className="rounded-sm bg-red-100 px-1 text-red-900">Removed</del> · The pre-screen
        below checked the whole new version, not only the changes.
      </p>
    </section>
  );
}
