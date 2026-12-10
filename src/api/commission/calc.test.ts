import assert from "node:assert/strict";
import test from "node:test";
import { bonusEligibility, computeCommission, evaluateRider, planMax } from "./calc";
import type { KpiInputs } from "./types";

const amounts = { assigned: 4000, additional: 3000, route: 2000, time: 1000 };
const policy = { amounts, naRule: "skip" as const };

// The worked example in the SRS (sections 3 and 4.2).
const srs: KpiInputs = {
  assignedEligible: 10, assignedVerified: 8,
  additionalEligible: 10, additionalVerified: 6,
  monitoredKm: 20, compliantKm: 19,
  timedEligible: 10, onTime: 9,
};

test("SRS example pays 3,200 + 1,800 + 1,900 + 900 = 7,800", () => {
  const r = computeCommission(policy, srs);
  assert.deepEqual(r.lines.map((l) => l.earned), [3200, 1800, 1900, 900]);
  assert.equal(r.commission, 7800);
});

test("the score is the share of the available commission that was earned", () => {
  const r = computeCommission(policy, srs);
  assert.equal(Math.round(r.score), 78);
  assert.equal(r.pool, 10000);
});

test("the most a plan can pay is just the sum of its amounts, with no 100% rule", () => {
  assert.equal(planMax(amounts), 10000);
  assert.equal(planMax({ assigned: 1234, additional: 0, route: 77, time: 5000 }), 6311);
  const odd = computeCommission({ amounts: { assigned: 1234, additional: 0, route: 77, time: 5000 }, naRule: "skip" }, srs);
  assert.equal(odd.lines[1].earned, 0); // a measure set to 0 is off
  assert.equal(odd.lines[1].explain, "Not part of this pay plan.");
});

test("a measure with nothing to count is left out when the plan says skip", () => {
  const r = computeCommission(policy, { ...srs, additionalEligible: 0, additionalVerified: 0 });
  assert.equal(r.lines[1].rate, null);
  assert.equal(r.lines[1].max, 0);
  assert.equal(r.pool, 7000);
});

test("a measure with nothing to count: 'full' pays it, 'zero' does not", () => {
  const none = { ...srs, additionalEligible: 0, additionalVerified: 0 };
  assert.equal(computeCommission({ ...policy, naRule: "full" }, none).lines[1].earned, 3000);
  assert.equal(computeCommission({ ...policy, naRule: "zero" }, none).lines[1].earned, 0);
});

test("a cycle with nothing measurable pays nothing, not NaN", () => {
  const empty: KpiInputs = { assignedEligible: 0, assignedVerified: 0, additionalEligible: 0, additionalVerified: 0, monitoredKm: 0, compliantKm: 0, timedEligible: 0, onTime: 0 };
  const r = computeCommission(policy, empty);
  assert.equal(r.commission, 0);
  assert.equal(r.score, 0);
});

test("achievement above 100% is capped", () => {
  const r = computeCommission(policy, { ...srs, assignedVerified: 12 });
  assert.equal(r.lines[0].earned, 4000);
});

test("bonus needs every condition", () => {
  const rules = { minVerifiedTasks: 20, minKpiScore: 60, maxConfirmedCriticalViolations: 0, minWorkingDays: 4 };
  assert.equal(bonusEligibility(rules, { verifiedTasks: 25, score: 70, confirmedCritical: 0, workingDays: 5 }).eligible, true);
  const r = bonusEligibility(rules, { verifiedTasks: 25, score: 70, confirmedCritical: 1, workingDays: 5 });
  assert.equal(r.eligible, false);
  assert.deepEqual(r.checks.filter((c) => !c.pass).map((c) => c.id), ["maxConfirmedCriticalViolations"]);
});

test("total payable = base + bonus + commission, and the bonus drops out when ineligible", () => {
  const p = { id: "p", name: "Bike", baseDaily: 2500, standardBonus: 5000, amounts, naRule: "skip" as const, evidence: [], eligibility: { minVerifiedTasks: 5, minKpiScore: 50, maxConfirmedCriticalViolations: 0, minWorkingDays: 3 } };
  const ok = evaluateRider(p, srs, { workingDays: 6, confirmedCritical: 0 });
  assert.equal(ok.pay.total, 6 * 2500 + 5000 + 7800);
  const blocked = evaluateRider(p, srs, { workingDays: 6, confirmedCritical: 1 });
  assert.equal(blocked.pay.bonus, 0);
  assert.equal(blocked.pay.total, 6 * 2500 + 7800);
});
