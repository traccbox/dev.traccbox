import type {
  EligibilityRules,
  KpiInputs,
  KpiKey,
  KpiAmounts,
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
  max: number; // most this measure can pay; 0 when it is off or skipped
  configured: number; // the amount set in the plan
  rate: number | null; // null = nothing to count
  creditedRate: number; // the rate actually paid on
  earned: number;
  explain: string;
}

export interface CommissionResult {
  lines: KpiLine[];
  pool: number; // the most commission available this week, after any skipped measures
  commission: number;
  score: number; // 0–100: how much of the available commission was earned
}

/** The most commission a plan can pay in a cycle: simply the sum of its amounts. */
export const planMax = (amounts: KpiAmounts) => KPI_KEYS.reduce((s, k) => s + (Number(amounts[k]) || 0), 0);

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

/**
 * Commission is the sum, over the measures, of (amount set for it) × (how much
 * of it the rider achieved). There is no 100% rule. A measure with nothing to
 * count follows the plan's rule: skip it, pay it in full, or pay nothing.
 */
export function computeCommission(
  policy: Pick<PayPolicy, "amounts" | "naRule">,
  inputs: KpiInputs,
): CommissionResult {
  const rates = achievementRates(inputs);
  const lines: KpiLine[] = KPI_KEYS.map((key) => {
    const configured = Math.max(0, Number(policy.amounts[key]) || 0);
    const rate = rates[key];
    let max = configured;
    let creditedRate = rate ?? 0;
    let explain = describeKpi(key, inputs);
    if (configured === 0) {
      explain = "Not part of this pay plan.";
    } else if (rate === null) {
      if (policy.naRule === "skip") {
        max = 0;
        explain = "Nothing to count yet, so it is left out this week.";
      } else if (policy.naRule === "full") {
        creditedRate = 1;
        explain = "Nothing to count yet. Paid in full under this plan.";
      } else {
        explain = "Nothing to count yet. Paid as zero under this plan.";
      }
    }
    return { key, max, configured, rate, creditedRate, earned: Math.round(max * creditedRate), explain };
  });
  const commission = lines.reduce((s, l) => s + l.earned, 0);
  const pool = lines.reduce((s, l) => s + l.max, 0);
  return { lines, pool, commission, score: pool > 0 ? (commission * 100) / pool : 0 };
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

// ─── Formatting ─────────────────────────────────────────────────────────────

export const naira = (n: number) => `₦${Math.round(n).toLocaleString("en-NG")}`;
export const percent = (r: number | null, digits = 0) => (r === null ? "n/a" : `${(r * 100).toFixed(digits)}%`);
