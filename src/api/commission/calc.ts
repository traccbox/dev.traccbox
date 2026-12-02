import type {
  EligibilityRules,
  KpiInputs,
  KpiKey,
  KpiWeights,
  NaRule,
  PayPolicy,
} from "./types";
import { KPI_KEYS } from "./types";

/**
 * Commission maths. Every function is pure, so the same code can explain a
 * number on screen and be checked against the backend's figures.
 *
 * Rounding: each KPI's commission is rounded to the nearest whole naira, and
 * the total is the sum of those rounded amounts (so a statement always adds up).
 */

export const KPI_META: Record<KpiKey, { label: string; short: string; color: string; unit: string }> = {
  assigned: { label: "Assigned tasks completed", short: "Assigned tasks", color: "#257de0", unit: "tasks" },
  additional: { label: "Additional tasks completed", short: "Extra tasks", color: "#f47230", unit: "tasks" },
  route: { label: "Route compliance", short: "Route", color: "#00b894", unit: "km" },
  time: { label: "Completed within time", short: "On time", color: "#6a4ce2", unit: "tasks" },
};

/** Achievement 0–1 for each KPI, or `null` when there is nothing to measure. */
export function achievementRates(i: KpiInputs): Record<KpiKey, number | null> {
  const rate = (part: number, whole: number) => (whole > 0 ? Math.min(1, Math.max(0, part / whole)) : null);
  return {
    assigned: rate(i.assignedVerified, i.assignedEligible),
    additional: rate(i.additionalVerified, i.additionalEligible),
    route: rate(i.compliantKm, i.monitoredKm),
    time: rate(i.onTime, i.timedEligible),
  };
}

export interface KpiLine {
  key: KpiKey;
  weight: number; // configured weight
  effectiveWeight: number; // after sharing out the weight of any "not applicable" KPI
  max: number; // most commission this KPI can pay
  rate: number | null; // null = nothing to measure
  creditedRate: number; // the rate actually paid on
  earned: number;
  points: number; // out of `effectiveWeight`
  explain: string;
}

export interface CommissionResult {
  lines: KpiLine[];
  pool: number;
  commission: number;
  score: number; // 0–100, sum of points
}

export const weightsTotal = (w: KpiWeights) => KPI_KEYS.reduce((s, k) => s + (Number(w[k]) || 0), 0);

export function describeKpi(key: KpiKey, i: KpiInputs): string {
  switch (key) {
    case "assigned":
      return `${i.assignedVerified} of ${i.assignedEligible} assigned tasks verified`;
    case "additional":
      return `${i.additionalVerified} of ${i.additionalEligible} additional tasks verified`;
    case "route":
      return `${i.compliantKm.toFixed(1)} of ${i.monitoredKm.toFixed(1)} km on route`;
    case "time":
      return `${i.onTime} of ${i.timedEligible} tasks finished in time`;
  }
}

export function computeCommission(
  policy: Pick<PayPolicy, "commissionPool" | "weights" | "naRule">,
  inputs: KpiInputs,
): CommissionResult {
  const rates = achievementRates(inputs);
  const rule: NaRule = policy.naRule;
  const applicableWeight = KPI_KEYS.filter((k) => rates[k] !== null).reduce((s, k) => s + policy.weights[k], 0);
  const totalWeight = weightsTotal(policy.weights) || 100;

  const lines: KpiLine[] = KPI_KEYS.map((key) => {
    const weight = policy.weights[key];
    const rate = rates[key];
    let effectiveWeight = weight;
    let creditedRate = rate ?? 0;
    let explain = describeKpi(key, inputs);

    if (rate === null) {
      if (rule === "redistribute") {
        effectiveWeight = 0;
        explain = "Nothing to measure yet. Its weight is shared across the other KPIs.";
      } else if (rule === "full") {
        creditedRate = 1;
        explain = "Nothing to measure yet. Credited in full under this policy.";
      } else {
        explain = "Nothing to measure yet. Credited as zero under this policy.";
      }
    } else if (rule === "redistribute" && applicableWeight > 0) {
      effectiveWeight = (weight / applicableWeight) * totalWeight;
    }

    const max = Math.round((policy.commissionPool * effectiveWeight) / totalWeight);
    const earned = Math.round(max * creditedRate);
    return {
      key,
      weight,
      effectiveWeight,
      max,
      rate,
      creditedRate,
      earned,
      points: (creditedRate * effectiveWeight * 100) / totalWeight,
      explain,
    };
  });

  const commission = lines.reduce((s, l) => s + l.earned, 0);
  const score = lines.reduce((s, l) => s + l.points, 0);
  return { lines, pool: policy.commissionPool, commission, score };
}

// ─── Standard bonus ─────────────────────────────────────────────────────────

export interface EligibilityCheck {
  id: keyof EligibilityRules;
  label: string;
  need: string;
  have: string;
  pass: boolean;
}

export function bonusEligibility(
  rules: EligibilityRules,
  stats: { verifiedTasks: number; score: number; confirmedCritical: number; workingDays: number },
): { eligible: boolean; checks: EligibilityCheck[] } {
  const checks: EligibilityCheck[] = [
    {
      id: "minVerifiedTasks",
      label: "Verified tasks",
      need: `at least ${rules.minVerifiedTasks}`,
      have: String(stats.verifiedTasks),
      pass: stats.verifiedTasks >= rules.minVerifiedTasks,
    },
    {
      id: "minKpiScore",
      label: "Performance score",
      need: `at least ${rules.minKpiScore}`,
      have: stats.score.toFixed(0),
      pass: stats.score >= rules.minKpiScore,
    },
    {
      id: "maxConfirmedCriticalViolations",
      label: "Confirmed critical violations",
      need: `no more than ${rules.maxConfirmedCriticalViolations}`,
      have: String(stats.confirmedCritical),
      pass: stats.confirmedCritical <= rules.maxConfirmedCriticalViolations,
    },
    {
      id: "minWorkingDays",
      label: "Working days",
      need: `at least ${rules.minWorkingDays}`,
      have: String(stats.workingDays),
      pass: stats.workingDays >= rules.minWorkingDays,
    },
  ];
  return { eligible: checks.every((c) => c.pass), checks };
}

// ─── Totals ─────────────────────────────────────────────────────────────────

export interface PayBreakdown {
  base: number;
  bonus: number;
  commission: number;
  other: number;
  adjustments: number;
  total: number;
}

export function totalPayable(p: Omit<PayBreakdown, "total" | "adjustments"> & { adjustments?: number }): PayBreakdown {
  const adjustments = p.adjustments ?? 0;
  return { ...p, adjustments, total: p.base + p.bonus + p.commission + p.other + adjustments };
}

/** The full picture for a rider and a cycle, from policy + counts. */
export function evaluateRider(
  policy: PayPolicy,
  inputs: KpiInputs,
  context: { workingDays: number; confirmedCritical: number },
) {
  const result = computeCommission(policy, inputs);
  const eligibility = bonusEligibility(policy.eligibility, {
    verifiedTasks: inputs.assignedVerified + inputs.additionalVerified,
    score: result.score,
    confirmedCritical: context.confirmedCritical,
    workingDays: context.workingDays,
  });
  const bonus = eligibility.eligible ? policy.standardBonus : 0;
  const pay = totalPayable({
    base: policy.baseDaily * context.workingDays,
    bonus,
    commission: result.commission,
    other: 0,
  });
  return { ...result, eligibility, pay };
}

// ─── Weights helper ─────────────────────────────────────────────────────────

/** Rescale to exactly 100 using largest-remainder rounding. */
export function rebalanceWeights(w: KpiWeights): KpiWeights {
  const total = weightsTotal(w);
  const raw = KPI_KEYS.map((k) => (total > 0 ? (w[k] / total) * 100 : 25));
  const floors = raw.map(Math.floor);
  let left = 100 - floors.reduce((s, x) => s + x, 0);
  raw
    .map((r, i) => ({ i, rem: r - floors[i] }))
    .sort((a, b) => b.rem - a.rem)
    .forEach(({ i }) => {
      if (left > 0) {
        floors[i] += 1;
        left -= 1;
      }
    });
  return Object.fromEntries(KPI_KEYS.map((k, i) => [k, floors[i]])) as KpiWeights;
}

// ─── Formatting ─────────────────────────────────────────────────────────────

export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const percent = (r: number | null, digits = 0) => (r === null ? "n/a" : `${(r * 100).toFixed(digits)}%`);
