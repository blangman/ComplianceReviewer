import assert from "node:assert/strict";
import { test } from "node:test";
import { assessLaunchRisk, compareQueueItems } from "./launch-risk";

const now = new Date("2026-12-03T15:00:00Z");
const inHours = (h: number) => new Date(now.getTime() + h * 36e5);

test("senior ad due in 10 hours is at risk (needs ~24)", () => {
  const r = assessLaunchRisk({ dueAt: inHours(10), now, route: "senior", status: "submitted" });
  assert.equal(r.status, "at_risk");
});

test("fast-lane ad due in 10 hours is on track", () => {
  assert.equal(
    assessLaunchRisk({ dueAt: inHours(10), now, route: "fast_lane", status: "in_review" }).status,
    "on_track",
  );
});

test("changes requested adds resubmission time", () => {
  // standard 12h + resubmit 8h = 20h needed; 16h left → at risk
  assert.equal(
    assessLaunchRisk({ dueAt: inHours(16), now, route: "standard", status: "changes_requested" })
      .status,
    "at_risk",
  );
});

test("past due is overdue; decided is done; unrouted counts as standard", () => {
  assert.equal(
    assessLaunchRisk({ dueAt: inHours(-2), now, route: "standard", status: "submitted" }).status,
    "overdue",
  );
  assert.equal(
    assessLaunchRisk({ dueAt: inHours(-2), now, route: "senior", status: "approved" }).status,
    "done",
  );
  assert.equal(
    assessLaunchRisk({ dueAt: inHours(11), now, route: null, status: "submitted" }).status,
    "at_risk",
  );
});

test("queue order: overdue, at risk, then due date, then risk score", () => {
  const item = (h: number, route: "fast_lane" | "standard" | "senior", score: number) => ({
    dueAt: inHours(h),
    riskScore: score,
    launch: assessLaunchRisk({ dueAt: inHours(h), now, route, status: "submitted" }),
  });
  const items = [
    item(72, "standard", 90),
    item(-1, "fast_lane", 5),
    item(20, "senior", 70),
    item(72, "standard", 30),
    item(48, "fast_lane", 10),
  ];
  const order = [...items].sort(compareQueueItems).map((i) => `${i.launch.status}:${i.riskScore}`);
  assert.deepEqual(order, ["overdue:5", "at_risk:70", "on_track:10", "on_track:90", "on_track:30"]);
});
