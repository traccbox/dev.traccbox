import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import api from "@/api/AxiosInstance";
import {
  approvePayout,
  calculatePayout,
  clockIn,
  clockOut,
  DEFAULT_PAGE_SIZE,
  exportPayouts,
  fetchAll,
  getAttendance,
  getAttendanceList,
  getPayouts,
  getPayoutSlip,
  getPayoutSummary,
  getSites,
  getWorker,
  getWorkerAttendance,
  getWorkerPayouts,
  getWorkers,
  markPayoutPaid,
  registerWorker,
} from "./api";
import type {
  CreateSiteInput,
  HistoryOptions,
  ListOptions,
  LocationInput,
  PageResult,
  PaymentMethod,
  RegisterWorkerInput,
} from "./types";
import { clockEvent, errorMessage, money } from "./utils";

export const PAYOUT_QUERY_KEYS = {
  sites: ["payout-sites"] as const,
  workers: ["payout-workers"] as const,
  worker: ["payout-worker"] as const,
  attendance: ["payout-attendance"] as const,
  payouts: ["payouts"] as const,
  summary: ["payout-summary"] as const,
  slip: ["payout-slip"] as const,
};

/** Clock events and payout changes ripple across every payroll view. */
const refreshPayroll = (queryClient: QueryClient) => {
  [
    PAYOUT_QUERY_KEYS.attendance,
    PAYOUT_QUERY_KEYS.payouts,
    PAYOUT_QUERY_KEYS.summary,
    PAYOUT_QUERY_KEYS.slip,
  ].forEach((queryKey) => queryClient.invalidateQueries({ queryKey }));
};

const nextPage = <T>(last: PageResult<T>) =>
  last.hasMore ? last.page + 1 : undefined;

const paged = <T extends ListOptions>(options: T) => ({
  limit: DEFAULT_PAGE_SIZE,
  ...options,
});

// ---- Sites ----------------------------------------------------------------

export function useInfiniteSites(search = "") {
  return useInfiniteQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.sites, "infinite", search],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getSites(paged({ page: pageParam, search: search || undefined })),
    getNextPageParam: nextPage,
  });
}

export function useCreateSite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateSiteInput) => {
      const response = await api.post("/work-areas", {
        name: payload.name,
        description: payload.project,
        type: "construction_site",
        status: "active",
        locations: [
          {
            name: payload.name,
            method: "manual",
            boundary: {
              kind: "circle",
              center: [payload.latitude, payload.longitude],
              radius: payload.geofence_radius,
            },
            address: payload.address,
          },
        ],
      });
      return response.data?.data ?? response.data;
    },
    onSuccess: () => {
      toast.success("Construction site registered");
      queryClient.invalidateQueries({ queryKey: PAYOUT_QUERY_KEYS.sites });
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Failed to create construction site")),
  });
}

// ---- Workers --------------------------------------------------------------

export function useWorkers(options: ListOptions = {}) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.workers, "page", options],
    queryFn: () => getWorkers(paged(options)),
    placeholderData: keepPreviousData,
  });
}

export function useAllWorkers() {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.workers, "all"],
    queryFn: () => fetchAll(getWorkers),
  });
}

export function useInfiniteWorkers(search = "") {
  return useInfiniteQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.workers, "infinite", search],
    initialPageParam: 1,
    queryFn: ({ pageParam }) =>
      getWorkers(paged({ page: pageParam, search: search || undefined })),
    getNextPageParam: nextPage,
  });
}

export function useWorkerDetails(workerId: string) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.worker, workerId],
    queryFn: () => getWorker(workerId),
    enabled: !!workerId,
  });
}

export function useWorkerAttendance(workerId: string, options: HistoryOptions) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.attendance, "history", workerId, options],
    queryFn: () => getWorkerAttendance(workerId, paged(options)),
    enabled: !!workerId,
  });
}

export function useWorkerPayouts(workerId: string, options: HistoryOptions) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.payouts, "history", workerId, options],
    queryFn: () => getWorkerPayouts(workerId, paged(options)),
    enabled: !!workerId,
  });
}

export function useRegisterWorker() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: RegisterWorkerInput) => registerWorker(payload),
    onSuccess: (worker) => {
      toast.success(
        worker?.name ? `${worker.name} registered` : "Worker registered",
      );
      queryClient.invalidateQueries({ queryKey: PAYOUT_QUERY_KEYS.workers });
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Failed to register worker")),
  });
}

// ---- Attendance -----------------------------------------------------------

export function useDailyAttendance(workerId: string, date: string) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.attendance, "day", workerId, date],
    queryFn: () => getAttendance(workerId, date),
    enabled: !!workerId && !!date,
  });
}

export function useAttendanceList(options: ListOptions = {}) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.attendance, "list", options],
    queryFn: () => getAttendanceList(paged(options)),
    placeholderData: keepPreviousData,
  });
}

interface ClockInput {
  workerId: string;
  siteId: string;
  location: LocationInput;
}

function useClockEvent(direction: "in" | "out") {
  const queryClient = useQueryClient();
  const label = direction === "in" ? "Clock-in" : "Clock-out";
  return useMutation({
    mutationFn: ({ workerId, siteId, location }: ClockInput) =>
      (direction === "in" ? clockIn : clockOut)(workerId, siteId, location),
    onSuccess: (attendance) => {
      const { status } = clockEvent(attendance, direction);
      if (status === "verified") {
        toast.success(`${label} verified inside the site boundary.`);
      } else if (status === "rejected") {
        toast.error(`${label} was rejected by the geofence check.`);
      } else {
        toast.warning(
          status
            ? `${label} recorded with status: ${status.replace(/_/g, " ")}.`
            : `${label} recorded.`,
        );
      }
    },
    onError: (error) => toast.error(errorMessage(error, `${label} failed`)),
    // A rejected event may still be stored, so refresh either way.
    onSettled: () => refreshPayroll(queryClient),
  });
}

export const useClockIn = () => useClockEvent("in");
export const useClockOut = () => useClockEvent("out");

// ---- Payouts --------------------------------------------------------------

export function usePayouts(options: ListOptions = {}) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.payouts, "page", options],
    queryFn: () => getPayouts(paged(options)),
    placeholderData: keepPreviousData,
  });
}

export function useAllPayouts(options: ListOptions, enabled = true) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.payouts, "all", options],
    queryFn: () => fetchAll(getPayouts, options),
    enabled,
  });
}

export function usePayoutSummary(options: ListOptions = {}) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.summary, options],
    queryFn: () => getPayoutSummary(options),
  });
}

export function usePayoutSlip(payoutId: string) {
  return useQuery({
    queryKey: [...PAYOUT_QUERY_KEYS.slip, payoutId],
    queryFn: () => getPayoutSlip(payoutId),
    enabled: !!payoutId,
  });
}

export function useExportPayouts() {
  return useMutation({ mutationFn: exportPayouts });
}

export function useCalculatePayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      workerId,
      attendanceId,
    }: {
      workerId: string;
      attendanceId: string;
    }) => calculatePayout(workerId, attendanceId),
    onSuccess: (payout) => {
      toast.success(
        payout?.amount == null
          ? "Payout calculated"
          : `Payout calculated: ${money(payout.amount)}`,
      );
      refreshPayroll(queryClient);
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Failed to calculate payout")),
  });
}

export function useApprovePayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ payoutId, note }: { payoutId: string; note?: string }) =>
      approvePayout(payoutId, note),
    onSuccess: () => {
      toast.success("Payout approved");
      refreshPayroll(queryClient);
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Failed to approve payout")),
  });
}

export function useMarkPayoutPaid() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      payoutId,
      paymentMethod,
      paymentReference,
      note,
    }: {
      payoutId: string;
      paymentMethod: PaymentMethod;
      paymentReference?: string;
      note?: string;
    }) => markPayoutPaid(payoutId, paymentMethod, paymentReference, note),
    onSuccess: () => {
      toast.success("Payment recorded");
      refreshPayroll(queryClient);
    },
    onError: (error) =>
      toast.error(errorMessage(error, "Failed to mark payout as paid")),
  });
}
