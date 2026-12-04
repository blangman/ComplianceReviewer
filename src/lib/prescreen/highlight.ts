// Splits ad text into plain and highlighted segments for the flags that quote it.
// Positions are found with indexOf rather than the stored offsets: Postgres counts characters,
// JavaScript counts UTF-16 units, so an emoji earlier in the ad would shift stored offsets.
// The database keeps the first occurrence of each quote, and so does indexOf.
import type { Severity } from "./types";

export interface HighlightInput {
  key: string; // flag id, used to link the highlight to its card
  quote: string | null;
  severity: Severity;
}

export interface Segment {
  text: string;
  flags: string[]; // keys of the flags covering this segment (empty = plain text)
  severity: Severity | null; // the most severe covering flag
}

const RANK: Record<Severity, number> = { high: 3, medium: 2, low: 1 };

export function highlightSegments(content: string, inputs: HighlightInput[]): Segment[] {
  const spans = inputs
    .filter((f) => f.quote)
    .map((f) => ({ ...f, start: content.indexOf(f.quote!) }))
    .filter((f) => f.start >= 0)
    .map((f) => ({ ...f, end: f.start + f.quote!.length }));
  const cuts = [...new Set([0, content.length, ...spans.flatMap((s) => [s.start, s.end])])].sort(
    (a, b) => a - b,
  );
  const out: Segment[] = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const [a, b] = [cuts[i], cuts[i + 1]];
    if (a === b) continue;
    const covering = spans.filter((s) => s.start <= a && s.end >= b);
    const severity = covering.length
      ? covering.reduce(
          (m, s) => (RANK[s.severity] > RANK[m] ? s.severity : m),
          covering[0].severity,
        )
      : null;
    const seg = { text: content.slice(a, b), flags: covering.map((s) => s.key), severity };
    const prev = out[out.length - 1];
    if (prev && prev.flags.join() === seg.flags.join()) prev.text += seg.text;
    else out.push(seg);
  }
  return out;
}
