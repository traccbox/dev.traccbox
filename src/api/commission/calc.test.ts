import assert from "node:assert/strict";
import test from "node:test";
import { bonusEligibility, computeCommission, evaluateRider, rebalanceWeights, weightsTotal } from "./calc";
import { DEFAULT_WEIGHTS, type KpiInputs } from "./types";

const policy = { commissionPool: 10000, weights: DEFAULT_WEIGHTS, naRule: "redistribute" as const };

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

test("SRS example scores 32, 18, 19 and 9 points", () => {
  const r = computeCommission(policy, srs);
  assert.deepEqual(r.lines.map((l) => Math.round(l.points)), [32, 18, 19, 9]);
  assert.equal(Math.round(r.score), 78);
});

test("each KPI's maximum matches the pool split (4,000 / 3,000 / 2,000 / 1,000)", () => {
  assert.deepEqual(computeCommission(policy, srs).lines.map((l) => l.max), [4000, 3000, 2000, 1000]);
});

test("default weights total 100 and rebalancing restores 100", () => {
  assert.equal(weightsTotal(DEFAULT_WEIGHTS), 100);
  const w = rebalanceWeights({ assigned: 50, additional: 50, route: 50, time: 50 });
  assert.equal(weightsTotal(w), 100);
  assert.deepEqual(w, { assigned: 25, additional: 25, route: 25, time: 25 });
  assert.equal(weightsTotal(rebalanceWeights({ assigned: 33, additional: 33, route: 33, time: 0 })), 100);
});

test("no additional tasks: weight is shared when the policy says redistribute", () => {
  const r = computeCommission(policy, { ...srs, additionalEligible: 0, additionalVerified: 0 });
  const extra = r.lines[1];
  assert.equal(extra.rate, null);
  assert.equal(extra.max, 0);
  assert.equal(r.lines.reduce((s, l) => s + l.max, 0), 10000); // the whole pool is still on offer
});

test("no additional tasks: 'full' credits it, 'zero' does not", () => {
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
  const p = { id: "p", category: "motorcycle" as const, name: "Bike", baseDaily: 2500, standardBonus: 5000, commissionPool: 10000, weights: DEFAULT_WEIGHTS, naRule: "redistribute" as const, evidence: [], eligibility: { minVerifiedTasks: 5, minKpiScore: 50, maxConfirmedCriticalViolations: 0, minWorkingDays: 3 } };
  const ok = evaluateRider(p, srs, { workingDays: 6, confirmedCritical: 0 });
  assert.equal(ok.pay.total, 6 * 2500 + 5000 + 7800);
  const blocked = evaluateRider(p, srs, { workingDays: 6, confirmedCritical: 1 });
  assert.equal(blocked.pay.bonus, 0);
  assert.equal(blocked.pay.total, 6 * 2500 + 7800);
});
