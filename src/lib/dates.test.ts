import assert from "node:assert/strict";
import { test } from "node:test";
import { addBusinessDays, computeDueAt } from "./dates";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("addBusinessDays skips weekends both ways", () => {
  // 2026-12-04 is a Friday
  assert.equal(iso(addBusinessDays(new Date("2026-12-04T12:00:00Z"), 1)), "2026-12-07");
  assert.equal(iso(addBusinessDays(new Date("2026-12-07T12:00:00Z"), -1)), "2026-12-04");
  assert.equal(iso(addBusinessDays(new Date("2026-12-03T12:00:00Z"), 3)), "2026-12-08");
});

test("due the business day before launch, 17:00 ET", () => {
  const now = new Date("2026-12-01T15:00:00Z");
  // launch Wed Dec 16 -> due Tue Dec 15
  assert.equal(iso(computeDueAt("2026-12-16", now)), "2026-12-15");
  // launch Mon Dec 14 -> due Fri Dec 11
  assert.equal(computeDueAt("2026-12-14", now).toISOString(), "2026-12-11T22:00:00.000Z");
});

test("no launch date: 3 business days after submission", () => {
  const now = new Date("2026-12-04T15:00:00Z"); // Friday
  assert.equal(iso(computeDueAt(null, now)), "2026-12-09");
});
