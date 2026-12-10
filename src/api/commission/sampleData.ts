/**
 * SAMPLE DATA. Nothing here comes from a server.
 *
 * Every screen in the Rider & Driver Commission module reads from this file
 * (through `store.tsx`) until the backend exists. Delete this file and point
 * the store at the real API; the types in `types.ts` stay.
 *
 * Everything is generated from one seeded script, so the numbers on every
 * screen agree with each other and never change between visits.
 */
import { evaluateRider, planMax } from "./calc";
import type { TeamMember } from "./staff";
import { densify, offsetMeters } from "./geo";
import {
  type AuditEntry,
  type CommissionConfig,
  type KpiInputs,
  type LatLng,
  type PayPolicy,
  type PaymentStatus,
  type Rider,
  type RiderTask,
  type Severity,
  type CaseStatus,
  type Statement,
  type StatusEvent,
  type Supervisor,
  type VehicleCategory,
  type Violation,
  type ViolationKind,
} from "./types";

export const SAMPLE_NOW = new Date("2026-12-02T10:30:00Z");
export const CURRENT_CYCLE = { start: "2026-11-30", end: "2026-12-06", label: "30 Nov – 6 Dec 2026" };
export const PREVIOUS_CYCLE = { start: "2026-11-23", end: "2026-11-29", label: "23 – 29 Nov 2026" };

// ─── Seeded randomness ──────────────────────────────────────────────────────

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = rng(20261202);
const between = (lo: number, hi: number) => lo + random() * (hi - lo);
const int = (lo: number, hi: number) => Math.floor(between(lo, hi + 1));
const pick = <T,>(xs: T[]): T => xs[Math.floor(random() * xs.length)];
const chance = (p: number) => random() < p;

const at = (iso: string, minutesAgo = 0) => new Date(new Date(iso).getTime() - minutesAgo * 60000).toISOString();

// ─── Configuration ──────────────────────────────────────────────────────────

const policy = (
  category: VehicleCategory,
  name: string,
  baseDaily: number,
  standardBonus: number,
  commissionPool: number,
  minVerifiedTasks: number,
): PayPolicy => ({
  id: `pol-${category}`,
  name,
  baseDaily,
  standardBonus,
  amounts: {
    assigned: Math.round(commissionPool * 0.4),
    additional: Math.round(commissionPool * 0.3),
    route: Math.round(commissionPool * 0.2),
    time: Math.round(commissionPool * 0.1),
  },
  naRule: "skip",
  eligibility: { minVerifiedTasks, minKpiScore: 60, maxConfirmedCriticalViolations: 0, minWorkingDays: 4 },
  evidence: ["otp", "photo"],
});

export const SAMPLE_CONFIG: CommissionConfig = {
  policies: [
    policy("motorcycle", "Motorcycle rider", 2500, 5000, 10000, 20),
    policy("van", "Van driver", 4500, 10000, 18000, 16),
    policy("truck", "Truck driver", 6500, 15000, 26000, 10),
  ],
  route: { corridorMeters: 150, sustainedDeviationSeconds: 60, maxStopMinutes: 10, gpsIntervalSeconds: 20, minAccuracyMeters: 50 },
  approval: { cycle: "weekly", supervisorReviews: true, secondApprovalAbove: 60000 },
};

export const SUPERVISORS: Supervisor[] = [
  { id: "sup-1", name: "Kemi Adebayo" },
  { id: "sup-2", name: "Ruth Ibekwe" },
  { id: "sup-3", name: "Dauda Lawal" },
  { id: "sup-4", name: "Ifeoma Chukwu" },
];

export const CLIENTS = ["Lagos Fresh Foods", "MedLink Pharma", "QuickParcel Express", "Sahel Building Supplies"];
export const LOCATIONS = ["Ikeja", "Lekki", "Victoria Island", "Abuja – Wuse"];

// ─── Riders and tasks ───────────────────────────────────────────────────────

const NAMES = [
  "Chinedu Okeke", "Musa Ibrahim", "Amaka Eze", "Tunde Balogun", "Ifeanyi Obi", "Sadiq Lawal",
  "Bola Adeyemi", "Emeka Nwosu", "Yakubu Danjuma", "Kelechi Anyanwu", "Segun Fashola", "Hauwa Bello",
  "Obinna Chukwu", "Femi Akande", "Chidera Uzor", "Abdul Garba", "Ngozi Okafor", "Dayo Ojo",
  "Ibrahim Sani", "Uche Nnamdi", "Tobi Ajayi", "Zainab Yusuf", "Gbenga Alabi", "Peter Okon",
];
const CATEGORY_PLAN: VehicleCategory[] = [
  ...Array(14).fill("motorcycle"), ...Array(6).fill("van"), ...Array(4).fill("truck"),
] as VehicleCategory[];

const TASK_TITLES: Record<VehicleCategory, string[]> = {
  motorcycle: ["Parcel drop", "Document pickup", "Pharmacy delivery", "Restaurant order", "Cash collection"],
  van: ["Bulk grocery delivery", "Store restock run", "Equipment drop", "Return pickup"],
  truck: ["Warehouse transfer", "Cement delivery", "Pallet haul", "Port pickup"],
};
const KM: Record<VehicleCategory, [number, number]> = { motorcycle: [3, 9], van: [6, 18], truck: [14, 40] };
const EXPECTED_MIN: Record<VehicleCategory, [number, number]> = { motorcycle: [20, 45], van: [35, 70], truck: [60, 120] };

const reg = (i: number) => `${pick(["LSR", "KJA", "APP", "EKY", "GGE"])}-${100 + ((i * 37) % 900)}${pick(["AA", "BC", "DE", "FG"])}`;

interface CycleResult {
  tasks: RiderTask[];
  inputs: KpiInputs;
}

function makeCycle(riderId: string, category: VehicleCategory, skill: number, cycleStart: string, originals: number, additionals: number, pendingShare: number, days: number): CycleResult {
  const tasks: RiderTask[] = [];
  const routeRate = Math.min(0.995, Math.max(0.7, 0.55 + skill * 0.45 + between(-0.05, 0.03)));
  const make = (kind: "original" | "additional", n: number) => {
    for (let i = 0; i < n; i += 1) {
      const day = Math.min(days - 1, Math.floor((i / Math.max(n, 1)) * days));
      const when = new Date(`${cycleStart}T07:30:00Z`);
      when.setUTCDate(when.getUTCDate() + day);
      when.setUTCMinutes(when.getUTCMinutes() + int(0, 600));
      const expectedMin = int(...EXPECTED_MIN[category]);
      const km = Math.round(between(...KM[category]) * 10) / 10;
      const roll = random();
      const isLast = day === days - 1 && pendingShare > 0 && chance(pendingShare * 3);
      let outcome: RiderTask["outcome"] = roll < skill ? "verified" : roll < skill + (1 - skill) * 0.65 ? "rejected" : "cancelled";
      if (isLast) outcome = "pending";
      const verified = outcome === "verified";
      const onTime = verified ? chance(Math.min(0.97, skill + 0.06)) : undefined;
      tasks.push({
        id: `TSK-${riderId.slice(-2)}${kind === "original" ? "A" : "X"}${String(tasks.length + 1).padStart(3, "0")}`,
        riderId,
        kind,
        title: pick(TASK_TITLES[category]),
        at: when.toISOString(),
        outcome,
        evidence: verified ? pick(["otp", "photo", "signature", "qr"] as const) : undefined,
        expectedMin,
        actualMin: verified ? Math.round(expectedMin * (onTime ? between(0.68, 1) : between(1.12, 1.5))) : undefined,
        onTime,
        km,
        note: outcome === "rejected" ? pick(["Customer reported item not received", "Proof photo did not match the address", "OTP not confirmed"]) : outcome === "cancelled" ? "Cancelled by dispatch. Excluded from scoring." : undefined,
      });
    }
  };
  make("original", originals);
  make("additional", additionals);
  tasks.sort((a, b) => b.at.localeCompare(a.at));

  const eligible = (k: "original" | "additional") => tasks.filter((t) => t.kind === k && t.outcome !== "cancelled");
  const verifiedOf = (k: "original" | "additional") => eligible(k).filter((t) => t.outcome === "verified");
  const completed = tasks.filter((t) => t.outcome === "verified");
  const timed = completed.slice(Math.min(1, completed.length > 6 ? 1 : 0)); // one approved delay exception
  const monitoredKm = Math.round(tasks.filter((t) => t.outcome === "verified" || t.outcome === "rejected").reduce((s, t) => s + t.km, 0) * 10) / 10;
  return {
    tasks,
    inputs: {
      assignedEligible: eligible("original").length,
      assignedVerified: verifiedOf("original").length,
      additionalEligible: eligible("additional").length,
      additionalVerified: verifiedOf("additional").length,
      monitoredKm,
      compliantKm: Math.round(monitoredKm * routeRate * 10) / 10,
      timedEligible: timed.length,
      onTime: timed.filter((t) => t.onTime).length,
    },
  };
}

const skills = [0.96, 0.9, 0.62, 0.84, 0.93, 0.7, 0.88, 0.58, 0.8, 0.92, 0.75, 0.97, 0.66, 0.86, 0.79, 0.95, 0.72, 0.83, 0.9, 0.6, 0.87, 0.94, 0.78, 0.68];

export const TASKS: Record<string, RiderTask[]> = {};
export const RIDERS: Rider[] = NAMES.map((name, i) => {
  const id = `rdr-${String(i + 1).padStart(2, "0")}`;
  const category = CATEGORY_PLAN[i];
  const skill = skills[i];
  const scale = category === "motorcycle" ? 1 : category === "van" ? 0.7 : 0.45;
  const prev = makeCycle(id, category, skill, PREVIOUS_CYCLE.start, Math.round(30 * scale) + int(0, 4), Math.round(8 * scale) + int(0, 2), 0, 7);
  const cur = makeCycle(id, category, skill, CURRENT_CYCLE.start, Math.round(10 * scale) + int(0, 2), Math.round(3 * scale) + int(0, 1), 0.18, 3);
  TASKS[id] = [...cur.tasks, ...prev.tasks];
  const pol = SAMPLE_CONFIG.policies.find((p) => p.id === `pol-${category}`)!;
  const dayPool = planMax(pol.amounts) / 6;
  return {
    id,
    planId: `pol-${category}`,
    bankName: ["GTBank", "Access Bank", "Zenith Bank", "UBA"][i % 4],
    accountNumber: String(2000000000 + i * 7919123 % 800000000).padStart(10, "0"),
    accountName: name.toUpperCase(),
    employeeId: `TB-R${String(1040 + i * 7)}`,
    name,
    phone: `+234 80${int(1, 9)} ${int(100, 999)} ${int(1000, 9999)}`,
    category,
    vehicleReg: reg(i),
    supervisorId: SUPERVISORS[i % 4].id,
    location: LOCATIONS[i % 4],
    client: CLIENTS[(i + Math.floor(i / 4)) % 4],
    joinedAt: `202${5 + (i % 2)}-0${1 + (i % 9)}-1${i % 9}`,
    workingDays: 2,
    current: cur.inputs,
    previous: prev.inputs,
    confirmedCritical: i === 2 ? 1 : 0, // matches the confirmed critical case in CASE_PLAN
    weekly: Array.from({ length: 7 }, () => Math.round(dayPool * skill * between(0.7, 1.15))),
  };
});

export const policyFor = (rider: Rider, policies = SAMPLE_CONFIG.policies) => policies.find((p) => p.id === rider.planId) ?? policies[0];

// ─── Route violations ───────────────────────────────────────────────────────

const BASE_ROUTES: LatLng[][] = [
  [[6.6018, 3.3515], [6.599, 3.356], [6.5955, 3.362], [6.592, 3.369], [6.588, 3.375], [6.584, 3.38]],
  [[6.4281, 3.4219], [6.4335, 3.4285], [6.4402, 3.434], [6.4468, 3.4412], [6.4519, 3.4488], [6.4575, 3.4551]],
  [[6.4474, 3.3903], [6.4527, 3.3968], [6.4596, 3.4021], [6.4655, 3.4098], [6.4701, 3.4173], [6.4756, 3.4242]],
];

function route(kind: ViolationKind, template: number, deviation: number): Pick<Violation, "planned" | "actual" | "offRoute" | "where"> {
  const planned = BASE_ROUTES[template % BASE_ROUTES.length];
  const actual = densify(planned, 4);
  const from = 8;
  const to = 15;
  if (kind === "route_deviation" || kind === "unauthorized_destination" || kind === "task_abandonment") {
    for (let i = from; i <= to; i += 1) {
      const bell = Math.sin(((i - from) / (to - from)) * Math.PI);
      const p = offsetMeters(actual[i], deviation * bell * 0.8, deviation * bell);
      actual[i] = p;
    }
    if (kind !== "route_deviation") {
      // Ends away from the approved destination.
      for (let i = to + 1; i < actual.length; i += 1) actual[i] = offsetMeters(actual[i], deviation * 0.8, deviation);
    }
    return { planned, actual, offRoute: [from, kind === "route_deviation" ? to : actual.length - 1], where: actual[Math.round((from + to) / 2)] };
  }
  const idx = 11;
  return { planned, actual, offRoute: [idx, idx], where: actual[idx] };
}

// One per route template, so the address matches where the route sits on the map.
const ADDRESSES = ["Obafemi Awolowo Way, Ikeja", "Admiralty Way, Lekki Phase 1", "Akin Adesola St, Victoria Island"];

const SEVERITY: Record<ViolationKind, Severity> = {
  route_deviation: "warning",
  unauthorized_destination: "critical",
  excessive_stop: "warning",
  task_abandonment: "critical",
  gps_interruption: "info",
  excessive_duration: "warning",
  suspicious_gps: "critical",
};

const CASE_PLAN: Array<[ViolationKind, CaseStatus, number, number, number, number, boolean]> = [
  // kind, status, rider index, minutes ago, duration (s), deviation (m), live
  ["route_deviation", "open", 2, 9, 140, 420, true],
  ["unauthorized_destination", "open", 7, 22, 610, 1800, true],
  ["excessive_stop", "investigating", 19, 95, 1260, 0, false],
  ["task_abandonment", "confirmed", 2, 1500, 0, 2600, false],
  ["gps_interruption", "open", 11, 40, 480, 0, true],
  ["route_deviation", "exception_approved", 5, 2900, 200, 380, false],
  ["suspicious_gps", "investigating", 14, 300, 0, 0, false],
  ["excessive_duration", "open", 21, 66, 2400, 0, true],
  ["route_deviation", "resolved", 9, 4300, 95, 240, false],
  ["unauthorized_destination", "escalated", 7, 5600, 880, 2100, false],
  ["route_deviation", "confirmed", 19, 7000, 180, 510, false],
  ["gps_interruption", "resolved", 3, 8300, 360, 0, false],
];

export const VIOLATIONS: Violation[] = CASE_PLAN.map(([kind, status, ri, minsAgo, durationSeconds, deviationMeters, live], n) => {
  const rider = RIDERS[ri];
  const geo = route(kind, n, deviationMeters || 300);
  const detectedAt = at(SAMPLE_NOW.toISOString(), minsAgo);
  const assigned = status === "open" ? undefined : rider.supervisorId;
  const notes: Violation["notes"] = [];
  if (status === "exception_approved") notes.push({ id: `n${n}a`, by: SUPERVISORS[0].name, at: at(detectedAt, -120), text: "Road closed at Ozumba Mbadiwe after a truck breakdown. Dispatch approved the detour." });
  if (status === "resolved") notes.push({ id: `n${n}b`, by: SUPERVISORS[1].name, at: at(detectedAt, -90), text: kind === "gps_interruption" ? "Phone lost signal in an underpass. Tracking resumed within 6 minutes." : "Rider took a shortcut to avoid flooding. Spoken to; within tolerance." });
  if (status === "confirmed") notes.push({ id: `n${n}c`, by: SUPERVISORS[2].name, at: at(detectedAt, -200), text: "Rider confirmed an unapproved personal stop. Case confirmed." });
  if (status === "escalated") notes.push({ id: `n${n}d`, by: SUPERVISORS[3].name, at: at(detectedAt, -150), text: "Destination change was not requested by the client. Passed to the operations manager." });
  if (status === "investigating") notes.push({ id: `n${n}e`, by: SUPERVISORS[ri % 4].name, at: at(detectedAt, -30), text: "Called the rider; waiting for a written explanation." });
  return {
    id: `VIO-${2040 + n}`,
    riderId: rider.id,
    taskId: TASKS[rider.id][n % 6].id,
    kind,
    severity: SEVERITY[kind],
    status,
    detectedAt,
    durationSeconds,
    deviationMeters,
    supervisorId: assigned,
    ...geo,
    address: ADDRESSES[n % BASE_ROUTES.length],
    kmAtStake: kind === "route_deviation" ? Math.round((deviationMeters / 1000) * 2 * 10) / 10 + 0.8 : kind === "gps_interruption" ? 0 : 2.4,
    notes,
    live,
  };
});

// ─── Statements ─────────────────────────────────────────────────────────────

const STATUS_PLAN: PaymentStatus[] = [
  "paid", "paid", "pending_approval", "awaiting_verification", "approved", "pending_approval",
  "paid", "pending_approval", "approved", "pending_approval", "approved", "paid",
  "pending_approval", "approved", "pending_approval", "awaiting_verification", "approved", "pending_approval",
  "paid", "reversed", "approved", "awaiting_verification", "approved", "pending_approval",
];
const ORDER: PaymentStatus[] = ["awaiting_verification", "pending_approval", "approved", "paid"];

function history(status: PaymentStatus, endIso: string, i: number): StatusEvent[] {
  const events: StatusEvent[] = [{ status: "accumulating", by: "System", at: at(endIso, 60 * 24 * 6) }];
  const stamp = (m: number) => at(SAMPLE_NOW.toISOString(), m);
  const reach = status === "reversed" ? "paid" : status;
  const upTo = ORDER.indexOf(reach);
  const who = ["System", "Kemi Adebayo (Supervisor)", "Ruth Ibekwe (Finance)", "Ruth Ibekwe (Finance)"];
  ORDER.slice(0, upTo + 1).forEach((s, n) => events.push({ status: s, by: who[n], at: stamp(2800 - n * 420 - i * 9) }));
  if (status === "reversed") events.push({ status, by: "Ruth Ibekwe (Finance)", at: stamp(180), note: "Paid twice by mistake; the second payment was reversed." });
  return events;
}

export const STATEMENTS: Statement[] = [];
RIDERS.forEach((rider, i) => {
  const pol = policyFor(rider);
  // Last closed cycle: a real statement.
  const prev = evaluateRider(pol, rider.previous, { workingDays: i % 7 === 3 ? 5 : 6, confirmedCritical: rider.confirmedCritical });
  const status = STATUS_PLAN[i];
  const adjustments = i === 4 ? [{ id: "adj-1", label: "Fuel top-up", originalTotal: prev.pay.total, newTotal: prev.pay.total + 2000, amount: 2000, reason: "Fuel price spike on the Lekki route, approved by operations.", by: "Ruth Ibekwe (Finance)", at: at(SAMPLE_NOW.toISOString(), 900) }] : i === 12 ? [{ id: "adj-2", label: "Damaged parcel deduction", originalTotal: prev.pay.total, newTotal: prev.pay.total - 1500, amount: -1500, reason: "Client invoice 4412: parcel damaged in transit. Policy section 4.", by: "Ruth Ibekwe (Finance)", at: at(SAMPLE_NOW.toISOString(), 700) }] : [];
  STATEMENTS.push({
    id: `st-w48-${String(i + 1).padStart(2, "0")}`,
    reference: `PAY-W48-${String(1001 + i)}`,
    riderId: rider.id,
    periodStart: PREVIOUS_CYCLE.start,
    periodEnd: PREVIOUS_CYCLE.end,
    base: prev.pay.base,
    bonus: prev.pay.bonus,
    bonusEligible: prev.eligibility.eligible,
    commission: prev.pay.commission,
    commissionByKpi: Object.fromEntries(prev.lines.map((l) => [l.key, l.earned])) as Statement["commissionByKpi"],
    other: 0,
    adjustments,
    status,
    history: history(status, `${PREVIOUS_CYCLE.end}T23:00:00Z`, i),
    transactionRef: status === "paid" || status === "reversed" ? `TRF-${770300 + i * 13}` : undefined,
    preparedBy: "System",
  });
});

/** The running (provisional) cycle for one rider. */
export function currentStatementValues(rider: Rider, policies = SAMPLE_CONFIG.policies) {
  return evaluateRider(policyFor(rider, policies), rider.current, { workingDays: rider.workingDays, confirmedCritical: rider.confirmedCritical });
}

/** Earlier closed cycles, for the rider profile. */
export const PAYMENT_HISTORY: Record<string, Array<{ periodStart: string; periodEnd: string; total: number; reference: string }>> = Object.fromEntries(
  RIDERS.map((rider, i) => {
    const pol = policyFor(rider);
    const base = evaluateRider(pol, rider.previous, { workingDays: 6, confirmedCritical: 0 }).pay.total;
    return [
      rider.id,
      [
        ["2026-11-16", "2026-11-22"], ["2026-11-09", "2026-11-15"], ["2026-11-02", "2026-11-08"],
      ].map(([periodStart, periodEnd], n) => ({
        periodStart,
        periodEnd,
        total: Math.round((base * (0.9 + ((i * 7 + n * 13) % 20) / 100)) / 50) * 50,
        reference: `PAY-W${47 - n}-${1001 + i}`,
      })),
    ];
  }),
);

// ─── Audit log ──────────────────────────────────────────────────────────────

export const AUDIT: AuditEntry[] = [
  { id: "au-1", at: at(SAMPLE_NOW.toISOString(), 190), by: "Ruth Ibekwe (Finance)", action: "Statement reversed", entity: "PAY-W48-1020", before: "Paid ₦31,450", after: "Reversed", reason: "Paid twice by mistake; the second payment was reversed." },
  { id: "au-2", at: at(SAMPLE_NOW.toISOString(), 700), by: "Ruth Ibekwe (Finance)", action: "Adjustment added", entity: "PAY-W48-1013", before: "₦24,800", after: "₦23,300", reason: "Client invoice 4412: parcel damaged in transit. Policy section 4." },
  { id: "au-3", at: at(SAMPLE_NOW.toISOString(), 900), by: "Ruth Ibekwe (Finance)", action: "Adjustment added", entity: "PAY-W48-1005", before: "₦27,260", after: "₦29,260", reason: "Fuel price spike on the Lekki route, approved by operations." },
  { id: "au-4", at: at(SAMPLE_NOW.toISOString(), 1500), by: "Dauda Lawal (Supervisor)", action: "Violation confirmed", entity: "VIO-2043", before: "Investigating", after: "Confirmed", reason: "Rider confirmed an unapproved personal stop." },
  { id: "au-5", at: at(SAMPLE_NOW.toISOString(), 2900), by: "Kemi Adebayo (Supervisor)", action: "Exception approved", entity: "VIO-2045", before: "Investigating", after: "Exception approved", reason: "Road closed after a truck breakdown." },
  { id: "au-6", at: at(SAMPLE_NOW.toISOString(), 4100), by: "Admin", action: "Policy changed", entity: "Motorcycle rider", before: "Commission pool ₦9,000", after: "Commission pool ₦10,000", reason: "Q4 incentive review." },
  { id: "au-7", at: at(SAMPLE_NOW.toISOString(), 4200), by: "Admin", action: "Policy changed", entity: "Route rules", before: "Corridor 100 m", after: "Corridor 150 m", reason: "Lagos road widths; fewer false alerts." },
  { id: "au-8", at: at(SAMPLE_NOW.toISOString(), 6000), by: "Ruth Ibekwe (Finance)", action: "Statements approved", entity: "9 statements", after: "Approved", reason: "Week 47 batch." },
];

// ─── Team list (sample) ─────────────────────────────────────────────────────

/** Stand-in for the team list: every rider is a Sales Rep, plus sales reps who are not riders yet, plus other roles. */
export const SAMPLE_TEAM: TeamMember[] = [
  ...RIDERS.map((r) => ({ id: r.id, name: r.name, email: `${r.name.toLowerCase().replace(/[^a-z]+/g, ".")}@example.com`, phone: r.phone, role: "Sales Rep" })),
  { id: "stf-s1", name: "Chidinma Okeke", email: "chidinma.okeke@example.com", phone: "+234 803 441 2290", role: "Sales Rep" },
  { id: "stf-s2", name: "Tunde Bakare", email: "tunde.bakare@example.com", phone: "+234 806 120 9981", role: "Sales_Rep" },
  { id: "stf-s3", name: "Amaka Obi", email: "amaka.obi@example.com", phone: "+234 809 515 7720", role: "Sales Rep" },
  { id: "stf-s4", name: "Yusuf Danjuma", email: "yusuf.danjuma@example.com", phone: "+234 802 884 1003", role: "Sales" },
  { id: "stf-h1", name: "Ruth Ibekwe", email: "ruth.ibekwe@example.com", phone: "+234 805 330 4410", role: "Finance" },
  { id: "stf-h2", name: "Kemi Adebayo", email: "kemi.adebayo@example.com", phone: "+234 807 220 1198", role: "Supervisor" },
  { id: "stf-h3", name: "Blessing Eze", email: "blessing.eze@example.com", phone: "+234 810 664 8821", role: "HR" },
  { id: "stf-h4", name: "Samuel Peters", email: "samuel.peters@example.com", phone: "+234 813 902 6677", role: "Admin" },
];
