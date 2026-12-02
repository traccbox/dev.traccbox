import type { DailyReport, OperationalTask } from "./types";

export interface WorkerAttendance {
  days: number;
  present: number;
  late: number;
  absent: number;
  /** Present or late, out of marked days. null when no report named this person. */
  rate: number | null;
  /** Most recent first. */
  history: { date: string; status: "present" | "late" | "absent" }[];
}

/** One person's attendance, read from the roster in each approved or pending daily report. */
export function workerAttendance(workerId: string, reports: DailyReport[]): WorkerAttendance {
  const history = reports
    .filter((r) => r.reviewStatus !== "returned")
    .flatMap((r) => {
      const m = r.attendance?.find((a) => a.workerId === workerId);
      return m ? [{ date: r.reportDate, status: m.status }] : [];
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  const count = (s: string) => history.filter((h) => h.status === s).length;
  const days = history.length;
  return {
    days, present: count("present"), late: count("late"), absent: count("absent"),
    rate: days ? ((count("present") + count("late")) / days) * 100 : null,
    history,
  };
}

export const tasksOfWorker = (workerId: string, tasks: OperationalTask[]): OperationalTask[] =>
  tasks.filter((t) => t.workerIds.includes(workerId) && t.status !== "cancelled");
