import React, { useState } from "react";
import {
  Building2,
  Calculator,
  Clock,
  FileText,
  MapPin,
  RefreshCw,
} from "lucide-react";
import {
  useAllPayouts,
  useAttendanceList,
  useCalculatePayout,
} from "@/api/payout/hooks";
import type { DailyAttendance, DailyPayout, DailyWorker } from "@/api/payout/types";
import {
  attendanceHours,
  canCalculatePayout,
  clockEvent,
  duration,
  EMPTY,
  errorMessage,
  localDate,
} from "@/api/payout/utils";
import PayoutSlipModal from "./PayoutSlipModal";
import SitePicker from "./SitePicker";
import WorkerPicker from "./WorkerPicker";
import WorkerDetailModal from "./WorkerDetailModal";
import StatusBadge from "./StatusBadge";
import Pagination, { usePageNumber } from "./Pagination";

export default function DailyAttendanceBoard() {
  const [date, setDate] = useState(localDate());
  const [siteId, setSiteId] = useState("");
  const [worker, setWorker] = useState<DailyWorker | null>(null);
  const [slip, setSlip] = useState<DailyPayout | null>(null);
  const [detailWorkerId, setDetailWorkerId] = useState<string | null>(null);

  const filters = {
    date: date || undefined,
    site_id: siteId || undefined,
    worker_id: worker?.id,
  };
  const [page, setPage] = usePageNumber(JSON.stringify(filters));
  const attendanceQuery = useAttendanceList({ ...filters, page });
  // Every matching payout, so a row is never offered "Calculate" for pay that exists.
  const payoutsQuery = useAllPayouts(filters);
  const calculate = useCalculatePayout();
  const rows = attendanceQuery.data?.data || [];
  const payouts = payoutsQuery.data || [];
  const getPayout = (attendance: DailyAttendance) =>
    payouts.find((p) =>
      p.attendance_id
        ? p.attendance_id === attendance.id
        : p.worker_id === attendance.worker_id && p.date === attendance.date,
    );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">
              Daily Attendance & Geofence Logs
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Server verified clock events, GPS evidence and hours worked.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            attendanceQuery.refetch();
            payoutsQuery.refetch();
          }}
          className="px-4 py-2 border rounded-xl text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${attendanceQuery.isFetching ? "animate-spin" : ""}`} />
          Refresh Attendance
        </button>
      </div>
      <div className="bg-white border rounded-2xl p-4 flex flex-col sm:flex-row gap-3">
        <div className="flex-1">
          <WorkerPicker value={worker} onChange={setWorker} allLabel="All Workers" className="p-2 border rounded-xl bg-white text-left text-sm" />
        </div>
        <SitePicker value={siteId} onChange={setSiteId} className="p-2 border rounded-xl bg-white text-left text-sm" />
        <input
          type="date"
          aria-label="Attendance date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="p-2 border rounded-xl text-sm"
        />
      </div>
      <div className="bg-white border rounded-2xl overflow-hidden">
        {attendanceQuery.isLoading ? (
          <div className="p-12 text-center text-slate-500">
            Loading attendance…
          </div>
        ) : attendanceQuery.isError ? (
          <div className="p-12 text-center text-red-600">
            {errorMessage(attendanceQuery.error, "Could not load attendance. Check access and try again.")}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            No attendance records for these filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 uppercase">
                <tr>
                  {[
                    "Worker Details",
                    "Assigned Site",
                    "Clock-In Event",
                    "Clock-Out Event",
                    "Hours Calculated",
                    "Actions",
                  ].map((x) => (
                    <th key={x} className="p-4">
                      {x}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((a) => {
                  const payout = getPayout(a);
                  return (
                    <tr
                      key={a.id || `${a.worker_id}-${a.date}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="p-4">
                        <button type="button" onClick={() => setDetailWorkerId(a.worker_id)} className="font-bold text-left hover:text-blue-700 hover:underline cursor-pointer">
                          {a.worker_name || a.worker?.name || a.worker_id}
                        </button>
                        <div className="text-slate-500">
                          {a.worker_id}
                          {a.worker?.role ? ` · ${a.worker.role}` : ""}
                        </div>
                      </td>
                      <td className="p-4">
                        <div className="flex gap-1 items-center">
                          <Building2 className="w-3 h-3" />
                          {a.site_name || a.site_id || EMPTY}
                        </div>
                        <span className="text-slate-400">{a.date}</span>
                      </td>
                      {(["in", "out"] as const).map((direction) => {
                        const event = clockEvent(a, direction);
                        return (
                          <td key={direction} className="p-4 space-y-1">
                            <b className="block">{event.time}</b>
                            <StatusBadge status={event.status} />
                            {event.distance != null && (
                              <div className="text-slate-500">
                                <MapPin className="inline w-3 h-3" /> {event.distance}m from edge
                              </div>
                            )}
                          </td>
                        );
                      })}
                      <td className="p-4">
                        {duration(attendanceHours(a))}
                        {a.status && <div className="text-slate-500">{a.status.replace(/_/g, " ")}</div>}
                      </td>
                      <td className="p-4 text-right">
                        {payout ? (
                          <button
                            type="button"
                            onClick={() => setSlip(payout)}
                            className="px-2 py-1 border rounded-lg whitespace-nowrap"
                          >
                            <FileText className="inline w-3 h-3 mr-1" />
                            View Slip
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!payoutsQuery.isSuccess || !canCalculatePayout(a) || calculate.isPending}
                            onClick={() =>
                              calculate.mutate({
                                workerId: a.worker_id,
                                attendanceId: a.id!,
                              })
                            }
                            className="px-2 py-1 bg-blue-600 text-white rounded-lg disabled:opacity-40 whitespace-nowrap"
                          >
                            <Calculator className="inline w-3 h-3 mr-1" />
                            Calculate Pay
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination result={attendanceQuery.data} page={page} onChange={setPage} />
      </div>
      {payoutsQuery.isError && (
        <p className="text-xs text-red-600">
          {errorMessage(payoutsQuery.error, "Could not load payouts, so pay cannot be calculated here.")}
        </p>
      )}
      <PayoutSlipModal
        open={!!slip}
        payout={slip}
        onClose={() => setSlip(null)}
      />
      <WorkerDetailModal workerId={detailWorkerId} onClose={() => setDetailWorkerId(null)} />
    </div>
  );
}
