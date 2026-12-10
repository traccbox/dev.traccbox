/**
 * Attendance rules. Staff clock in with their own phone (checked against the work area) or the
 * supervisor scans their ID card. Late and Absent come from the shift start plus a grace period
 * the admin sets, never from the supervisor's opinion.
 */
import type { AttendanceMark, AttendanceStatus } from "./types";

export interface ShiftRule {
  /** HH:MM, 24 hour. Taken from the work area's working hours when there is one. */
  shiftStart: string;
  /** Minutes after the shift start that still count as on time. */
  graceMinutes: number;
}

export const DEFAULT_SHIFT: ShiftRule = { shiftStart: "08:00", graceMinutes: 15 };

/** What the screens show. "Clocked out" wins once someone has left for the day. */
export type AttendanceDisplay = "present" | "late" | "absent" | "clocked_out";

const startOf = (date: string, hhmm: string): Date => {
  const [h, m] = hhmm.split(":").map(Number);
  const d = new Date(`${date}T00:00:00`);
  d.setHours(h || 0, m || 0, 0, 0);
  return d;
};

/**
 * Arrival for one person on one day.
 * "pending" means it is too early to call: they may still be on the way.
 */
export function arrivalStatus(
  clockIn: string | undefined,
  date: string,
  rule: ShiftRule,
  now: Date = new Date(),
): AttendanceStatus | "pending" {
  const deadline = new Date(startOf(date, rule.shiftStart).getTime() + rule.graceMinutes * 60_000);
  if (clockIn) return new Date(clockIn) <= deadline ? "present" : "late";
  return now > deadline ? "absent" : "pending";
}

export const displayStatus = (m: Pick<AttendanceMark, "status" | "clockOut">): AttendanceDisplay =>
  m.status !== "absent" && m.clockOut ? "clocked_out" : m.status;

/** Manual attendance is the exception path: it always needs a reason and a photo or note as evidence. */
export function manualEntryProblem(reason: string, evidence: string[]): string | null {
  if (reason.trim().length < 5) return "Say why it could not be recorded normally (at least a few words).";
  if (evidence.length === 0) return "Add a photo or evidence reference.";
  return null;
}

export interface DaySummary {
  assigned: number;
  present: number;
  late: number;
  absent: number;
  clockedOut: number;
  manual: number;
  /** Nobody has recorded them yet. */
  notReported: number;
}

/** Counts for one day. `assigned` is the whole team, so people with no mark yet show as not reported. */
export function summariseDay(marks: AttendanceMark[], assigned: number): DaySummary {
  const count = (f: (m: AttendanceMark) => boolean) => marks.filter(f).length;
  return {
    assigned,
    present: count((m) => displayStatus(m) === "present"),
    late: count((m) => displayStatus(m) === "late"),
    absent: count((m) => m.status === "absent"),
    clockedOut: count((m) => displayStatus(m) === "clocked_out"),
    manual: count((m) => m.source === "manual"),
    notReported: Math.max(0, assigned - marks.length),
  };
}
