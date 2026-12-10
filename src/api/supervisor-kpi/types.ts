/**
 * Industry-agnostic domain model for Workforce & Supervisor operations.
 *
 * Nothing here is specific to one business: wording, units, the daily report
 * form, the KPI scorecard and the pay rules are all workspace configuration.
 * The same shapes are what the backend API and the mobile app exchange.
 */

// ─── Workspace configuration ────────────────────────────────────────────────

export type IndustryKey =
  | "construction"
  | "logistics"
  | "retail"
  | "manufacturing"
  | "healthcare"
  | "facilities"
  | "custom";

/** What this business calls things. Drives every label in the dashboard + mobile app. */
export interface Terminology {
  location: string;
  locations: string;
  supervisor: string;
  supervisors: string;
  worker: string;
  workers: string;
  task: string;
  tasks: string;
}

export interface CurrencyConfig {
  code: string; // ISO 4217, e.g. NGN
}

export type ReportFieldType =
  | "number"
  | "text"
  | "longtext"
  | "yesno"
  | "rating" // 1–5
  | "select"
  | "photo";

export interface ReportField {
  id: string;
  label: string;
  type: ReportFieldType;
  required: boolean;
  options?: string[]; // for "select"
  help?: string;
}

export interface ReportTemplate {
  /** Ask for workers assigned / present (feeds the attendance KPI). */
  includeAttendance: boolean;
  /** Reports must be filed on these days (0 = Sunday … 6 = Saturday). */
  requiredDays: number[];
  /** Hour of the day (0–23) after which a report for that day counts as late. */
  cutoffHour: number;
  fields: ReportField[];
}

export type SystemMetricKey =
  | "plan_completeness"
  | "output_achievement"
  | "quality_pass_rate"
  | "on_time_delivery"
  | "completion_rate"
  | "attendance_rate"
  | "report_compliance"
  | "incident_control"
  | "punctuality"
  | "rework_control"
  | "gps_compliance";

export type KpiMetricSource = "system" | "report_field" | "manual";

export interface KpiMetricConfig {
  id: string;
  label: string;
  description: string;
  weight: number; // 0–100, enabled weights should total 100
  enabled: boolean;
  source: KpiMetricSource;
  systemKey?: SystemMetricKey; // source === "system"
  fieldId?: string; // source === "report_field" (rating, yes/no or number field)
  /** Number questions only: is a bigger answer better (sales) or worse (defects)? */
  direction?: "higher" | "lower";
  /** Number questions only: the answer that earns 100% for one report. */
  target?: number;
}

export type BonusMode = "none" | "proportional" | "tiered";

export interface PayTier {
  minScore: number; // KPI score at or above which this tier applies
  payoutPercent: number; // % of the maximum bonus paid
}

export interface PayRules {
  bonusMode: BonusMode;
  /** KPI score below which no bonus is paid (proportional + tiered). */
  minScoreForBonus: number;
  tiers: PayTier[];
}

/** What a supervisor may do in the mobile app. */
export interface SupervisorPermissions {
  createTasks: boolean;
  reassignTasks: boolean;
  manageTeam: boolean;
  reviewOwnTasks: boolean;
}

export interface TaskTemplate {
  id: string;
  name: string;
  unit: string;
  defaultTarget?: number;
  requiresReview: boolean;
  requiresEvidence: boolean;
  /** How finished work is checked. Defaults from requiresReview. */
  verification?: VerificationLevel;
  checklist: string[];
  /** What the checklist is called, e.g. "Patrol checkpoints" or "Opening routine". */
  checklistLabel?: string;
}

export interface WorkspaceConfig {
  industry: IndustryKey;
  terms: Terminology;
  currency: CurrencyConfig;
  units: string[];
  /** What kinds of incidents this business records (safety, failed delivery, patient fall…). */
  incidentTypes: string[];
  /** When a shift starts and how long people have to clock in before they are Late. */
  attendance: { shiftStart: string; graceMinutes: number };
  /** Share of finished tasks (0–100) picked at random for someone to inspect in person. */
  verification: { randomInspectionPercent: number };
  report: ReportTemplate;
  kpi: KpiMetricConfig[];
  pay: PayRules;
  permissions: SupervisorPermissions;
}

// ─── Core records ───────────────────────────────────────────────────────────

/**
 * A place work happens. The source of truth is the Work Areas module: a linked
 * location carries the work area's id and a cached copy of its details.
 * "local" locations only exist in sample data / older drafts.
 */
export interface WorkLocation {
  id: string; // work area id when source === "work_area"
  source: "work_area" | "local";
  name: string;
  address?: string;
  type?: string;
  latitude?: number;
  longitude?: number;
  geofenceRadius?: number; // metres
  status: "active" | "archived";
}

export type SupervisorStatus = "invited" | "active" | "suspended";

export interface Supervisor {
  id: string;
  /** The staff record this supervisor is. Name, phone and email are managed there. */
  staffId?: string;
  name: string;
  phone: string;
  email?: string;
  employeeCode?: string;
  title?: string;
  locationIds: string[];
  fixedPay: number;
  maxBonus: number;
  status: SupervisorStatus;
  invitedAt?: string;
  activatedAt?: string;
  createdAt: string;
  notes?: string;
}

export interface Worker {
  id: string;
  name: string;
  phone?: string;
  supervisorId: string;
  locationId?: string;
  status: "active" | "inactive";
}

// ─── Tasks ──────────────────────────────────────────────────────────────────

export type TaskStatus =
  | "assigned"
  | "in_progress"
  | "on_hold"
  | "under_review"
  | "rework"
  | "completed"
  | "cancelled";

/** How finished work is checked before it counts as completed. */
export type VerificationLevel = "automatic" | "remote" | "physical";

/** Who did the work and who handed it in. */
export type CompletionMode = "self" | "on_behalf" | "supervisor_did";

/** The accountability trail for a finished task. */
export interface CompletionRecord {
  mode: CompletionMode;
  executorId: string;
  executorName: string;
  executorRole: "worker" | "supervisor";
  submittedById: string;
  submittedByName: string;
  submittedAt: string;
  /** Why the supervisor stepped in (on_behalf / supervisor_did). */
  reason?: string;
  approvedById?: string;
  approvedByName?: string;
  approvedAt?: string;
}

/** A site visit to check finished work. Required for physical tasks, and for a random sample of others. */
export interface Inspection {
  reason: "physical" | "random";
  inspectorName?: string;
  doneAt?: string;
  result?: "passed" | "failed";
  note?: string;
}

export type TaskPriority = "low" | "normal" | "high" | "urgent";

/** Was the update sent from inside the location's geofence? Worked out by the mobile app / server. */
export type SiteCheck = "on_site" | "near_site" | "off_site" | "unknown";

export interface TaskProgressEntry {
  id: string;
  increment: number;
  cumulative: number;
  createdAt: string;
  recordedBy: string;
  source: "mobile" | "dashboard";
  note: string;
  evidence: string[];
  site?: SiteCheck;
  distanceM?: number;
}

export interface ChecklistItem {
  id: string;
  label: string;
  done: boolean;
  /** When it was ticked, and where from (patrol checkpoints, opening routines). */
  doneAt?: string;
  site?: SiteCheck;
}

export interface OperationalTask {
  id: string;
  code: string;
  title: string;
  description: string;
  templateId?: string;
  locationId: string;
  supervisorId: string;
  workerIds: string[];
  unit: string;
  targetQuantity: number;
  /** Cumulative output reported by the supervisor. */
  submittedOutput: number;
  /** Output covered by the latest review. */
  reviewedOutput: number;
  /** Output accepted by the reviewer. */
  approvedOutput: number;
  status: TaskStatus;
  priority: TaskPriority;
  requiresReview: boolean;
  requiresEvidence: boolean;
  verification?: VerificationLevel;
  completion?: CompletionRecord;
  inspection?: Inspection;
  startsAt: string;
  dueAt: string;
  checklist: ChecklistItem[];
  progress: TaskProgressEntry[];
  reworkCount: number;
  reviewNote?: string;
  completedAt?: string;
  createdAt: string;
  createdBy: string;
  /** Set when a routine created this task for one day. */
  scheduleId?: string;
  occurrenceDate?: string; // YYYY-MM-DD
}

/** A repeating job: the system creates the task on each chosen day. */
export interface RoutineSchedule {
  id: string;
  title: string;
  templateId?: string;
  locationId: string;
  supervisorId: string;
  workerIds: string[];
  days: number[]; // 0 = Sunday … 6 = Saturday
  startHour: number;
  dueHour: number;
  target: number;
  unit: string;
  active: boolean;
  createdAt: string;
}

// ─── Daily reports ──────────────────────────────────────────────────────────

export type ReportReviewStatus = "submitted" | "approved" | "returned";
export type ReportAnswer = string | number | boolean;

export type AttendanceStatus = "present" | "late" | "absent";

/** How the attendance was recorded. */
export type AttendanceSource = "self" | "id_card" | "manual";

export interface AttendanceMark {
  workerId: string;
  /** Arrival: on time, late or absent. Leaving shows as "clocked out" via clockOut. */
  status: AttendanceStatus;
  clockIn?: string;
  clockOut?: string;
  source?: AttendanceSource;
  /** Manual entries only: why it could not be recorded normally, and the proof. */
  reason?: string;
  evidence?: string[];
  markedBy?: string;
}

export interface DailyReport {
  id: string;
  supervisorId: string;
  locationId: string;
  reportDate: string; // YYYY-MM-DD
  workersAssigned: number;
  workersPresent: number; // present + late
  /** Who was there. Older reports only have the two counts above. */
  attendance?: AttendanceMark[];
  site?: SiteCheck;
  distanceM?: number;
  answers: Record<string, ReportAnswer>;
  submittedAt: string;
  source: "mobile" | "dashboard";
  reviewStatus: ReportReviewStatus;
  reviewNote?: string;
  reviewedAt?: string;
}

// ─── Incidents ──────────────────────────────────────────────────────────────

export type IncidentSeverity = "low" | "medium" | "high" | "critical";
export type IncidentStatus = "open" | "investigating" | "closed";

export interface Incident {
  id: string;
  code: string; // INC-001
  type: string; // one of config.incidentTypes
  severity: IncidentSeverity;
  title: string;
  description: string;
  locationId: string;
  supervisorId: string;
  reportedAt: string;
  reportedBy: string;
  source: "mobile" | "dashboard";
  status: IncidentStatus;
  ownerId?: string; // the supervisor responsible for follow-up
  resolution?: string;
  closedAt?: string;
  site?: SiteCheck;
}

// ─── KPI ────────────────────────────────────────────────────────────────────

export interface ManualScore {
  id: string;
  supervisorId: string;
  metricId: string;
  period: string; // YYYY-MM
  score: number; // 0–100
  note?: string;
  recordedAt: string;
}

export interface KpiComponent {
  metricId: string;
  label: string;
  source: KpiMetricSource;
  weight: number;
  achievement: number | null;
  evidenceCount: number;
  detail: string;
  weightedScore: number | null;
}

export interface SupervisorKpiResult {
  score: number | null;
  components: KpiComponent[];
  eligibleWeight: number;
}

// ─── Payroll ────────────────────────────────────────────────────────────────

export type PaymentStatus = "pending" | "approved" | "paid";

export interface PayItem {
  id: string;
  label: string;
  amount: number;
}

export interface SupervisorPayrollRecord {
  id: string;
  supervisorId: string;
  period: string; // YYYY-MM
  fixedPay: number;
  maxBonus: number;
  kpiScore: number | null; // snapshot, refreshed until approved
  bonus: number;
  allowances: PayItem[];
  deductions: PayItem[];
  status: PaymentStatus;
  createdAt: string;
  approvedAt?: string;
  paidAt?: string;
  paymentReference?: string;
}

// ─── Persisted workspaces ───────────────────────────────────────────────────

/** Everything that belongs to one workspace. Nothing is shared between them. */
export interface WorkspaceData {
  config: WorkspaceConfig;
  locations: WorkLocation[];
  supervisors: Supervisor[];
  workers: Worker[];
  templates: TaskTemplate[];
  schedules: RoutineSchedule[];
  tasks: OperationalTask[];
  reports: DailyReport[];
  incidents: Incident[];
  manualScores: ManualScore[];
  payroll: SupervisorPayrollRecord[];
}

/** One business line / industry the company runs, e.g. "Acme Construction". */
export interface Workspace extends WorkspaceData {
  id: string;
  name: string;
  createdAt: string;
}

export interface WorkspaceRoot {
  activeId: string | null;
  workspaces: Workspace[];
}
