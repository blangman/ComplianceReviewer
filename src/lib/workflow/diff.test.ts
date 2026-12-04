import assert from "node:assert/strict";
import { test } from "node:test";
import { diffWords } from "./diff";

const join = ({ segments }: ReturnType<typeof diffWords>, keep: "added" | "removed") =>
  segments
    .filter((s) => s.type === "same" || s.type === keep)
    .map((s) => s.text)
    .join("");

test("rebuilds both versions exactly", () => {
  const a = "Get approved instantly — guaranteed!\n\nNo credit check.";
  const b = "Check your rate in minutes.\n\nChecking your rate won't affect your credit score.";
  const d = diffWords(a, b);
  assert.equal(join(d, "removed"), a);
  assert.equal(join(d, "added"), b);
});

test("marks only the changed words when the edits are far apart", () => {
  const d = diffWords(
    "Rates from 5.99% for qualified borrowers with good credit today",
    "APRs from 5.99% for qualified borrowers with good credit now",
  );
  assert.deepEqual(
    d.segments.filter((s) => s.type !== "same").map((s) => [s.type, s.text.trim()]),
    [
      ["removed", "Rates"],
      ["added", "APRs"],
      ["removed", "today"],
      ["added", "now"],
    ],
  );
  assert.deepEqual([d.added, d.removed], [2, 2]);
});

test("a short shared word between two edits joins the edit, removed block then added", () => {
  const d = diffWords("Rates from 5.99% today", "APRs from 7.99% today");
  assert.deepEqual(d.segments, [
    { type: "removed", text: "Rates from 5.99%" },
    { type: "added", text: "APRs from 7.99%" },
    { type: "same", text: " today" },
  ]);
  assert.deepEqual([d.added, d.removed], [2, 2]); // "from" isn't counted as changed
});

test("identical versions have no changes", () => {
  const d = diffWords("Same copy.", "Same copy.");
  assert.deepEqual(d, { segments: [{ type: "same", text: "Same copy." }], added: 0, removed: 0 });
});

test("very long ads fall back to a line diff and still rebuild", () => {
  const a = Array.from({ length: 2500 }, (_, i) => `word${i}`).join(" ");
  const b = a.replace("word10 ", "changed ");
  const d = diffWords(a, b);
  assert.equal(join(d, "removed"), a);
  assert.equal(join(d, "added"), b);
});
