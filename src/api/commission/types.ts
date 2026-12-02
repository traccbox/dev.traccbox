/**
 * Domain model for Rider & Driver Commission.
 *
 * UI-first: these shapes are what the screens need, and what the backend API
 * document will be written from. Money is whole naira. Times are ISO 8601 in
 * UTC, stamped by the server. Distances are metres unless a name says `Km`.
 */

// ─── KPIs ───────────────────────────────────────────────────────────────────

export type KpiKey = "assigned" | "additional" | "route" | "time";
export const KPI_KEYS: KpiKey[] = ["assigned", "additional", "route", "time"];

export type KpiWeights = Record<KpiKey, number>;
export const DEFAULT_WEIGHTS: KpiWeights = { assigned: 40, additional: 30, route: 20, time: 10 };

/** The raw counts a cycle's KPIs are calculated from. */
export interface KpiInputs {
  assignedEligible: number; // original tasks assigned, minus approved exclusions
  assignedVerified: number;
  additionalEligible: number;
  additionalVerified: number;
  monitoredKm: number; // eligible distance with usable GPS
  compliantKm: number;
  timedEligible: number; // completed tasks that count towards timing
  onTime: number;
}

/** What to do when a KPI has nothing to measure (e.g. no additional tasks were offered). */
export type NaRule = "redistribute" | "full" | "zero";

// ─── Policy ─────────────────────────────────────────────────────────────────

export type VehicleCategory = "motorcycle" | "van" | "truck";
export type EvidenceType = "otp" | "photo" | "signature" | "qr";

export interface EligibilityRules {
  minVerifiedTasks: number;
  minKpiScore: number; // 0–100
  maxConfirmedCriticalViolations: number;
  minWorkingDays: number;
}

export interface PayPolicy {
  id: string;
  category: VehicleCategory;
  name: string;
  baseDaily: number; // base payment per working day, kept separate from bonus and commission
  standardBonus: number; // per cycle
  commissionPool: number; // per cycle, the most commission a rider can earn
  weights: KpiWeights;
  naRule: NaRule;
  eligibility: EligibilityRules;
  evidence: EvidenceType[]; // proof required before a task counts
}

export interface RouteRules {
  corridorMeters: number;
  sustainedDeviationSeconds: number;
  maxStopMinutes: number;
  gpsIntervalSeconds: number;
  minAccuracyMeters: number; // fixes less accurate than this are ignored, never penalised
}

export type PayCycle = "daily" | "weekly" | "monthly";

export interface ApprovalRules {
  cycle: PayCycle;
  supervisorReviews: boolean;
  secondApprovalAbove: number; // statements above this total need a second approver
}

export interface CommissionConfig {
  policies: PayPolicy[];
  route: RouteRules;
  approval: ApprovalRules;
}

// ─── People ─────────────────────────────────────────────────────────────────

export interface Supervisor {
  id: string;
  name: string;
}

export interface Rider {
  id: string;
  employeeId: string;
  name: string;
  phone: string;
  category: VehicleCategory;
  vehicleReg: string;
  supervisorId: string;
  location: string;
  client: string;
  joinedAt: string;
  workingDays: number; // this cycle so far
  current: KpiInputs; // current cycle, provisional
  previous: KpiInputs; // last closed cycle
  confirmedCritical: number; // confirmed critical violations this cycle
  weekly: number[]; // provisional commission earned, last 7 days (for the trend)
}

// ─── Tasks ──────────────────────────────────────────────────────────────────

export type TaskKind = "original" | "additional";
export type TaskOutcome = "verified" | "rejected" | "pending" | "cancelled";

export interface RiderTask {
  id: string;
  riderId: string;
  kind: TaskKind;
  title: string;
  at: string;
  outcome: TaskOutcome;
  evidence?: EvidenceType;
  expectedMin: number;
  actualMin?: number;
  onTime?: boolean;
  km: number;
  note?: string;
}

// ─── Payments ───────────────────────────────────────────────────────────────

export type PaymentStatus =
  | "accumulating"
  | "awaiting_verification"
  | "pending_approval"
  | "approved"
  | "processing"
  | "paid"
  | "failed"
  | "reversed";

export const PAYMENT_FLOW: PaymentStatus[] = [
  "accumulating",
  "awaiting_verification",
  "pending_approval",
  "approved",
  "processing",
  "paid",
];

export interface Adjustment {
  id: string;
  label: string;
  originalTotal: number;
  newTotal: number;
  amount: number; // signed difference
  reason: string;
  by: string;
  at: string;
}

export interface StatusEvent {
  status: PaymentStatus;
  by: string;
  at: string;
  note?: string;
}

export interface Statement {
  id: string;
  reference: string;
  riderId: string;
  periodStart: string;
  periodEnd: string;
  base: number;
  bonus: number; // 0 when not eligible
  bonusEligible: boolean;
  commission: number;
  commissionByKpi: Record<KpiKey, number>;
  other: number;
  adjustments: Adjustment[];
  status: PaymentStatus;
  history: StatusEvent[];
  transactionRef?: string;
  preparedBy: string;
}

// ─── Route violations ───────────────────────────────────────────────────────

export type ViolationKind =
  | "route_deviation"
  | "unauthorized_destination"
  | "excessive_stop"
  | "task_abandonment"
  | "gps_interruption"
  | "excessive_duration"
  | "suspicious_gps";

export type Severity = "info" | "warning" | "critical";

export type CaseStatus =
  | "open"
  | "investigating"
  | "exception_approved"
  | "confirmed"
  | "resolved"
  | "escalated";

export type LatLng = [number, number];

export interface CaseNote {
  id: string;
  by: string;
  at: string;
  text: string;
}

export interface Violation {
  id: string;
  riderId: string;
  taskId: string;
  kind: ViolationKind;
  severity: Severity;
  status: CaseStatus;
  detectedAt: string;
  durationSeconds: number;
  deviationMeters: number;
  supervisorId?: string;
  planned: LatLng[];
  actual: LatLng[];
  /** Indices into `actual` that fall outside the approved corridor. */
  offRoute: [number, number];
  where: LatLng;
  address: string;
  /** Km of the cycle's monitored distance this case would remove from compliance if confirmed. */
  kmAtStake: number;
  notes: CaseNote[];
  live: boolean;
}

// ─── Audit ──────────────────────────────────────────────────────────────────

export interface AuditEntry {
  id: string;
  at: string;
  by: string;
  action: string;
  entity: string;
  before?: string;
  after?: string;
  reason?: string;
}
