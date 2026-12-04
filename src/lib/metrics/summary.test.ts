import assert from "node:assert/strict";
import { test } from "node:test";
import {
  byRoute,
  formatHours,
  formatRate,
  median,
  summarize,
  weekStart,
  weeklyCycle,
  type MetricRow,
} from "./summary";

const row = (o: Partial<MetricRow>): MetricRow => ({
  route: "standard",
  is_simulated: true,
  submitted_at: "2026-11-02T10:00:00Z",
  first_review_at: "2026-11-02T12:00:00Z",
  decided_at: "2026-11-03T10:00:00Z",
  rounds: 1,
  reviewer_minutes: "10.0",
  queue_wait_hours: "2.00",
  cycle_hours: "24.00",
  first_pass: true,
  on_time: true,
  ...o,
});

test("median of odd and even lists, empty is null", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
});

test("summarize counts decided ads for per-ad figures; open ads don't drag averages", () => {
  const s = summarize([
    row({ cycle_hours: "24", reviewer_minutes: "10", rounds: 1, first_pass: true }),
    row({
      cycle_hours: "72",
      reviewer_minutes: "30",
      rounds: 2,
      first_pass: false,
      on_time: false,
    }),
    row({
      decided_at: null,
      cycle_hours: null,
      reviewer_minutes: "5",
      first_pass: null,
      on_time: null,
    }),
  ]);
  assert.equal(s.ads, 3);
  assert.equal(s.decided, 2);
  assert.equal(s.cycleHoursAvg, 48);
  assert.equal(s.rounds, 1.5);
  assert.equal(s.reviewerMinutes, 20);
  assert.equal(s.firstPassRate, 0.5);
  assert.equal(s.onTimeRate, 0.5);
  assert.equal(s.queueWaitHoursAvg, 2); // all three were opened
  assert.equal(s.adsPerReviewerWeek, 75); // 25 h × 60 ÷ 20 min
});

test("summarize of nothing is all nulls, not NaN", () => {
  const s = summarize([]);
  assert.equal(s.cycleHoursAvg, null);
  assert.equal(s.firstPassRate, null);
  assert.equal(s.adsPerReviewerWeek, null);
});

test("byRoute splits routed ads and gives each queue's share", () => {
  const r = byRoute([
    row({ route: "fast_lane" }),
    row({ route: "senior" }),
    row({ route: "senior" }),
    row({ route: null }),
  ]);
  assert.deepEqual(
    r.map((x) => [x.route, x.share, x.summary.ads]),
    [
      ["fast_lane", 1 / 3, 1],
      ["standard", 0, 0],
      ["senior", 2 / 3, 2],
    ],
  );
});

test("weekStart is Monday UTC; weeklyCycle groups by submission week, oldest first", () => {
  assert.equal(weekStart("2026-11-08T23:00:00Z"), "2026-11-02"); // Sunday → previous Monday
  assert.equal(weekStart("2026-11-09T00:00:00Z"), "2026-11-09");
  const w = weeklyCycle(
    [
      row({ submitted_at: "2026-11-10T09:00:00Z", cycle_hours: "30" }),
      row({ submitted_at: "2026-11-03T09:00:00Z", cycle_hours: "10" }),
      row({
        submitted_at: "2026-11-04T09:00:00Z",
        decided_at: "2026-11-12T09:00:00Z",
        cycle_hours: "20",
      }),
      row({ submitted_at: "2026-11-05T09:00:00Z", decided_at: null, cycle_hours: null }),
    ],
    1,
  );
  assert.deepEqual(w, [
    { week: "2026-11-02", decided: 2, medianHours: 15 },
    { week: "2026-11-09", decided: 1, medianHours: 30 },
  ]);
  assert.deepEqual(weeklyCycle([row({})]), []); // under the default 5 ads: left out
});

test("capacity isn't computed from sub-minute demo reviews", () => {
  assert.equal(summarize([row({ reviewer_minutes: "0.02" })]).adsPerReviewerWeek, null);
});

test("formatting", () => {
  assert.equal(formatHours(19.42), "19 h");
  assert.equal(formatHours(3.6), "3.6 h");
  assert.equal(formatHours(36.86), "1.5 days");
  assert.equal(formatHours(108), "4.5 days");
  assert.equal(formatHours(null), "—");
  assert.equal(formatHours(23.99), "1.0 days");
  assert.equal(formatRate(0.634), "63%");
});
