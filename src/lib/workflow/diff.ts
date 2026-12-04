// Word-level diff between two versions of an ad, so a reviewer checks only what changed.
// Whitespace runs are tokens too, so joining the segments rebuilds either version exactly.

export interface DiffSegment {
  type: "same" | "added" | "removed";
  text: string;
}

/** Above this many token pairs the LCS table gets expensive: fall back to a line diff. */
const MAX_CELLS = 4_000_000;

const tokenize = (s: string, byLine: boolean) =>
  byLine ? (s.match(/[^\n]*\n|[^\n]+$/g) ?? []) : (s.match(/\s+|[^\s]+/g) ?? []);

export interface Diff {
  segments: DiffSegment[];
  /** Words actually added and removed (before folding short shared fragments into edits). */
  added: number;
  removed: number;
}

export function diffWords(before: string, after: string): Diff {
  let a = tokenize(before, false);
  let b = tokenize(after, false);
  if (a.length * b.length > MAX_CELLS) {
    a = tokenize(before, true);
    b = tokenize(after, true);
  }
  const n = a.length;
  const m = b.length;
  // lcs[i][j] = length of the longest common subsequence of a[i..] and b[j..]
  const lcs = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
    }
  }
  const out: DiffSegment[] = [];
  const push = (type: DiffSegment["type"], text: string) => {
    const last = out[out.length - 1];
    if (last?.type === type) last.text += text;
    else out.push({ type, text });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      push("same", a[i]);
      i++;
      j++;
    } else if (lcs[i + 1][j] >= lcs[i][j + 1]) {
      push("removed", a[i++]);
    } else {
      push("added", b[j++]);
    }
  }
  while (i < n) push("removed", a[i++]);
  while (j < m) push("added", b[j++]);
  return { segments: readable(out), ...changedWords(out) };
}

/** An unchanged stretch this short between two edits reads as noise ("a", "to", "of"). */
const isAnchor = (text: string) =>
  (text.match(/[^\s]+/g)?.length ?? 0) >= 3 || text.replace(/\s/g, "").length >= 15;

/**
 * Fold short unchanged fragments between edits into the edit, and show each edited stretch as
 * one removed block followed by one added block, the way a person would mark up a rewrite.
 */
function readable(segs: DiffSegment[]): DiffSegment[] {
  const out: DiffSegment[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed) out.push({ type: "removed", text: removed });
    if (added) out.push({ type: "added", text: added });
    removed = added = "";
  };
  segs.forEach((seg, k) => {
    const between = k > 0 && k < segs.length - 1;
    if (seg.type === "same" && (!between || isAnchor(seg.text))) {
      flush();
      out.push(seg);
    } else if (seg.type === "same") {
      removed += seg.text;
      added += seg.text;
    } else if (seg.type === "removed") {
      removed += seg.text;
    } else {
      added += seg.text;
    }
  });
  flush();
  return out;
}

/** Number of changed words (whitespace-only changes don't count). */
function changedWords(segments: DiffSegment[]): { added: number; removed: number } {
  const words = (s: string) => s.match(/[^\s]+/g)?.length ?? 0;
  return {
    added: segments.filter((s) => s.type === "added").reduce((n, s) => n + words(s.text), 0),
    removed: segments.filter((s) => s.type === "removed").reduce((n, s) => n + words(s.text), 0),
  };
}
