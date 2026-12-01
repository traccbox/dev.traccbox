import type {
  DailyAttendance,
  DailyWorker,
  GeofenceStatus,
  PayoutSummary,
} from "./types";

export const EMPTY = "—";

/** `YYYY-MM-DD` in the user's own timezone (`toISOString` would give the UTC day). */
export function localDate(date: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const money = (amount?: number | null): string =>
  amount == null ? EMPTY : `₦${Number(amount).toLocaleString()}`;

export function duration(hours?: number | null): string {
  if (hours == null) return EMPTY;
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export const attendanceHours = (a?: DailyAttendance | null) =>
  a?.hours_worked ??
  (a?.hours_worked_minutes == null ? undefined : a.hours_worked_minutes / 60);

export interface ClockEvent {
  recorded: boolean;
  /** True when the event counts, i.e. it exists and was not rejected. */
  accepted: boolean;
  time: string;
  status?: GeofenceStatus;
  distance?: number;
}

/** Reads a clock event from either the nested or the flat response fields. */
export function clockEvent(
  attendance: DailyAttendance | null | undefined,
  direction: "in" | "out",
): ClockEvent {
  const evidence = attendance?.[`clock_${direction}`];
  const flatTime = attendance?.[`clock_${direction}_time`];
  const status = evidence?.status || attendance?.[`clock_${direction}_status`];
  const recorded = !!(evidence?.timestamp || flatTime || status);
  const time =
    flatTime ||
    (evidence?.timestamp
      ? new Date(evidence.timestamp).toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        })
      : EMPTY);
  return {
    recorded,
    accepted: recorded && status !== "rejected",
    time,
    status,
    distance: evidence?.distance_m,
  };
}

/** A payout can be calculated once both clock events exist and neither was rejected. */
export const canCalculatePayout = (a?: DailyAttendance | null): boolean =>
  !!a?.id && clockEvent(a, "in").accepted && clockEvent(a, "out").accepted;

export function workerSiteId(worker?: DailyWorker): string {
  if (!worker) return "";
  if (worker.site_id) return worker.site_id;
  if (typeof worker.site === "string") return worker.site;
  return worker.site?.id || worker.work_area_id || "";
}

/** Prefers the server's explanation over axios's generic status message. */
export function errorMessage(error: any, fallback: string): string {
  const body = error?.response?.data;
  const detail = body?.detail ?? body?.message;
  if (typeof detail === "string" && detail) return detail;
  if (Array.isArray(detail) && detail.length) {
    return detail.map((item) => item?.msg || String(item)).join("; ");
  }
  return error?.message || fallback;
}

/** The summary's total, or the sum of its status buckets when all three are present. */
export function summaryTotal(
  summary: PayoutSummary | undefined,
  field: "count" | "amount",
): number | undefined {
  if (summary?.total?.[field] != null) return summary.total[field];
  const values = [summary?.pending, summary?.approved, summary?.paid].map(
    (bucket) => bucket?.[field],
  );
  return values.every((value) => value != null)
    ? values.reduce((sum, value) => sum! + value!, 0)
    : undefined;
}
