import React, { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import Pagination from "@/components/dashboard/Pagination";
import { EmptyState, ErrorState, TableSkeleton } from "@/components/dashboard/States";
import { getEmployeeTrips } from "@/api/travels/apiTravels";
import type { TravelTrip } from "@/api/travels/types";

const PER_PAGE = 10;
const inputCls = "h-9 rounded-lg border border-gray-200 px-3 text-xs text-gray-700 bg-white";

/** One person's trip history (GET /travel/employees/{id}/trips). */
const EmployeeTripsDrawer: React.FC<{
  employee: { id: string; name: string } | null;
  onClose: () => void;
  onViewTrip: (trip: TravelTrip) => void;
}> = ({ employee, onClose, onViewTrip }) => {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    setFrom("");
    setTo("");
    setPage(1);
  }, [employee?.id]);

  const params = { start_date: from || undefined, end_date: to || undefined, page, per_page: PER_PAGE };
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["travel-employee-trips", employee?.id, params],
    queryFn: () => getEmployeeTrips(employee!.id, params),
    enabled: !!employee,
    placeholderData: keepPreviousData,
  });
  const rows = data?.data ?? [];
  const total = data?.meta?.total ?? rows.length;
  const km = rows.reduce((s, r) => s + (Number(r.distance_km) || 0), 0);

  return (
    <Sheet open={!!employee} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>{employee?.name ?? "Trips"}</SheetTitle>
          <SheetDescription>Trip history. Choose a trip to play its route.</SheetDescription>
        </SheetHeader>
        <div className="mt-4 flex flex-wrap gap-2">
          <input type="date" aria-label="History from" className={inputCls} value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} />
          <input type="date" aria-label="History to" className={inputCls} value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} />
        </div>
        <p className="mt-3 text-xs text-gray-500">{total} trips · {km.toFixed(1)} km on this page</p>
        <div className="mt-2">
          {isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : isLoading ? (
            <TableSkeleton />
          ) : rows.length === 0 ? (
            <EmptyState title="No trips in this period" />
          ) : (
            <ul className="space-y-2">
              {rows.map((r) => (
                <li key={r.id}>
                  <button className="w-full rounded-xl border border-gray-100 p-3 text-left hover:border-blue-200 hover:bg-blue-50/40" onClick={() => onViewTrip(r)}>
                    <span className="flex items-center justify-between text-sm">
                      <span className="font-medium text-gray-900">{r.date}</span>
                      <span className="font-semibold text-[#1658E5]">{r.distance_km} km</span>
                    </span>
                    <span className="mt-1 block text-[11px] text-gray-500">
                      Moving {r.time_moving_label} · idle {r.idle_time_label} · {r.stops_count} stops · {r.check_in ?? "—"} to {r.check_out ?? "—"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {total > PER_PAGE && <Pagination page={page} pageSize={PER_PAGE} total={total} onPageChange={setPage} />}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default EmployeeTripsDrawer;
