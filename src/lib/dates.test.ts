import assert from "node:assert/strict";
import { test } from "node:test";
import { addBusinessDays, computeDueAt, dueState } from "./dates";

const iso = (d: Date) => d.toISOString().slice(0, 10);

test("addBusinessDays skips weekends both ways", () => {
  // 2026-12-04 is a Friday
  assert.equal(iso(addBusinessDays(new Date("2026-12-04T12:00:00Z"), 1)), "2026-12-07");
  assert.equal(iso(addBusinessDays(new Date("2026-12-07T12:00:00Z"), -1)), "2026-12-04");
  assert.equal(iso(addBusinessDays(new Date("2026-12-03T12:00:00Z"), 3)), "2026-12-08");
});

test("due 2 business days before launch", () => {
  const now = new Date("2026-12-01T15:00:00Z");
  // launch Wed Dec 16 -> due Mon Dec 14
  assert.equal(iso(computeDueAt("2026-12-16", now)), "2026-12-14");
  // launch Mon Dec 14 -> due Thu Dec 10
  assert.equal(iso(computeDueAt("2026-12-14", now)), "2026-12-10");
});

test("no launch date: 3 business days after submission", () => {
  const now = new Date("2026-12-04T15:00:00Z"); // Friday
  assert.equal(iso(computeDueAt(null, now)), "2026-12-09");
});

test("launch too soon: due now, never in the past", () => {
  const now = new Date("2026-12-03T15:00:00Z");
  assert.equal(computeDueAt("2026-12-04", now).getTime(), now.getTime());
});

test("dueState", () => {
  const now = new Date("2026-12-03T15:00:00Z");
  assert.equal(dueState(new Date("2026-12-03T14:00:00Z"), now), "overdue");
  assert.equal(dueState(new Date("2026-12-04T10:00:00Z"), now), "due_soon");
  assert.equal(dueState(new Date("2026-12-06T10:00:00Z"), now), "ok");
});
