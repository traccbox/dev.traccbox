import api from "@/api/AxiosInstance";
import type {
  DailyAttendance,
  DailyPayout,
  DailyWorker,
  HistoryOptions,
  ListOptions,
  LocationInput,
  PageResult,
  PaymentMethod,
  PayoutSite,
  PayoutSlip,
  PayoutSummary,
  RegisterWorkerInput,
} from "./types";

export const DEFAULT_PAGE_SIZE = 25;
const MAX_PAGE_SIZE = 100;

/** Returns the payload of an API response, including an explicit `data: null`. */
const unwrap = <T>(response: any): T => {
  const body = response?.data;
  if (body && typeof body === "object") {
    if ("data" in body) return body.data as T;
    if ("result" in body) return body.result as T;
  }
  return body as T;
};

export const toPage = <T>(
  response: any,
  options: ListOptions = {},
): PageResult<T> => {
  const body = response?.data ?? response?.results ?? response;
  const data: T[] = Array.isArray(body)
    ? body
    : (body?.items ?? body?.results ?? body?.data ?? []);
  const meta = response?.meta ?? body?.meta ?? {};
  const total = meta.total ?? body?.total ?? response?.total;
  const page = Number(
    meta.page ?? body?.page ?? response?.page ?? options.page ?? 1,
  );
  const limit = Number(
    meta.limit ??
      body?.limit ??
      response?.limit ??
      options.limit ??
      DEFAULT_PAGE_SIZE,
  );
  return {
    data,
    total: Number(total ?? (page - 1) * limit + data.length),
    page,
    limit,
    // Without a server total, a full page means there may be another one.
    hasMore:
      total != null ? page * limit < Number(total) : data.length >= limit,
  };
};

/** Walks every page of a list endpoint. */
export async function fetchAll<T>(
  fetchPage: (options: ListOptions) => Promise<PageResult<T>>,
  options: ListOptions = {},
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; page <= 100; page += 1) {
    const result = await fetchPage({ ...options, page, limit: MAX_PAGE_SIZE });
    rows.push(...result.data);
    if (!result.hasMore || result.data.length === 0) return rows;
  }
  throw new Error("Too many records. Narrow the filters and try again.");
}

export async function getSites(
  options: ListOptions = {},
): Promise<PageResult<PayoutSite>> {
  return toPage<PayoutSite>(
    (await api.get("/sites", { params: options })).data,
    options,
  );
}
export async function getWorkers(
  options: ListOptions = {},
): Promise<PageResult<DailyWorker>> {
  return toPage<DailyWorker>(
    (await api.get("/workers", { params: options })).data,
    options,
  );
}
export async function registerWorker(
  payload: RegisterWorkerInput,
): Promise<DailyWorker> {
  const { staff_id, site_id, daily_wage, standard_hours, payment_method, bank_name, account_number, account_name } = payload;
  if (payment_method === "transfer" && (!bank_name || !account_number || !account_name)) {
    throw new Error("Bank name, account number, and account name are required for transfer payments.");
  }
  return unwrap<DailyWorker>(await api.post("/workers", {
    staff_id, site_id, daily_wage, standard_hours, payment_method,
    ...(payment_method === "transfer" ? { bank_name, account_number, account_name } : {}),
  }));
}
export async function getWorker(id: string): Promise<DailyWorker> {
  return unwrap<DailyWorker>(
    await api.get(`/workers/${encodeURIComponent(id)}`),
  );
}
export async function getWorkerAttendance(
  id: string,
  options: HistoryOptions = {},
): Promise<PageResult<DailyAttendance>> {
  return toPage<DailyAttendance>(
    (
      await api.get(`/workers/${encodeURIComponent(id)}/attendance`, {
        params: options,
      })
    ).data,
    options,
  );
}
export async function getWorkerPayouts(
  id: string,
  options: HistoryOptions = {},
): Promise<PageResult<DailyPayout>> {
  return toPage<DailyPayout>(
    (
      await api.get(`/workers/${encodeURIComponent(id)}/payouts`, {
        params: options,
      })
    ).data,
    options,
  );
}
/** Resolves to `null` when the worker has no attendance record for that day. */
export async function getAttendance(
  id: string,
  date: string,
): Promise<DailyAttendance | null> {
  try {
    return (
      unwrap<DailyAttendance | null>(
        await api.get(
          `/attendance/${encodeURIComponent(id)}/${encodeURIComponent(date)}`,
        ),
      ) || null
    );
  } catch (error: any) {
    if (error?.response?.status === 404) return null;
    throw error;
  }
}
export async function getAttendanceList(
  options: ListOptions = {},
): Promise<PageResult<DailyAttendance>> {
  return toPage<DailyAttendance>(
    (await api.get("/attendance", { params: options })).data,
    options,
  );
}
export async function clockIn(
  workerId: string,
  siteId: string,
  location: LocationInput,
): Promise<DailyAttendance> {
  return unwrap<DailyAttendance>(
    await api.post("/attendance/clock-in", {
      worker_id: workerId,
      site_id: siteId,
      ...location,
    }),
  );
}
export async function clockOut(
  workerId: string,
  siteId: string,
  location: LocationInput,
): Promise<DailyAttendance> {
  return unwrap<DailyAttendance>(
    await api.post("/attendance/clock-out", {
      worker_id: workerId,
      site_id: siteId,
      ...location,
    }),
  );
}
export async function calculatePayout(
  workerId: string,
  attendanceId: string,
): Promise<DailyPayout> {
  return unwrap<DailyPayout>(
    await api.post("/payouts/calculate", {
      worker_id: workerId,
      attendance_id: attendanceId,
    }),
  );
}
export async function getPayouts(
  options: ListOptions = {},
): Promise<PageResult<DailyPayout>> {
  return toPage<DailyPayout>(
    (await api.get("/payouts", { params: options })).data,
    options,
  );
}
export async function getPayoutSummary(
  options: ListOptions = {},
): Promise<PayoutSummary> {
  return unwrap<PayoutSummary>(
    await api.get("/payouts/summary", { params: options }),
  );
}
export async function approvePayout(
  id: string,
  note?: string,
): Promise<DailyPayout> {
  return unwrap<DailyPayout>(
    await api.post(
      `/payouts/${encodeURIComponent(id)}/approve`,
      note ? { note } : undefined,
    ),
  );
}
export async function markPayoutPaid(
  id: string,
  paymentMethod: PaymentMethod,
  paymentReference?: string,
  note?: string,
): Promise<DailyPayout> {
  return unwrap<DailyPayout>(
    await api.post(`/payouts/${encodeURIComponent(id)}/paid`, {
      payment_method: paymentMethod,
      payment_reference: paymentReference || undefined,
      note: note || undefined,
    }),
  );
}
export async function getPayoutSlip(id: string): Promise<PayoutSlip> {
  return unwrap<PayoutSlip>(
    await api.get(`/payouts/${encodeURIComponent(id)}/slip`),
  );
}
export async function exportPayouts(
  options: Pick<ListOptions, "from" | "to" | "status" | "site_id"> = {},
): Promise<Blob> {
  return (
    await api.get("/payouts/export", {
      params: { format: "csv", ...options },
      responseType: "blob",
    })
  ).data as Blob;
}
