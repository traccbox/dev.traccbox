import React, { useState } from "react";
import {
  Smartphone,
  Compass,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Calculator,
  FileText,
  Loader2,
  MapPin,
} from "lucide-react";
import {
  useAllPayouts,
  useCalculatePayout,
  useClockIn,
  useClockOut,
  useDailyAttendance,
  useWorkerDetails,
} from "@/api/payout/hooks";
import { describeSite, previewGeofence } from "@/api/payout/geo";
import {
  attendanceHours,
  canCalculatePayout,
  clockEvent,
  duration,
  EMPTY,
  errorMessage,
  localDate,
  money,
  workerSiteId,
} from "@/api/payout/utils";
import { toast } from "sonner";
import PayoutSlipModal from "./PayoutSlipModal";
import type { DailyPayout, DailyWorker, LocationInput } from "@/api/payout/types";
import SitePicker, { useSiteOptions } from "./SitePicker";
import WorkerPicker from "./WorkerPicker";
import StatusBadge from "./StatusBadge";

interface Position extends LocationInput {
  capturedAt: Date;
}

/** Reads a fresh position from the device. Never substitutes another location. */
const readDevicePosition = () =>
  new Promise<Position>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation is not supported by this browser."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
          capturedAt: new Date(),
        }),
      (error) => reject(new Error(`GPS error: ${error.message}`)),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
    );
  });

export default function WorkerClockInPortal() {
  const [worker, setWorker] = useState<DailyWorker | null>(null);
  // `null` means "use the worker's assigned site".
  const [siteOverride, setSiteOverride] = useState<string | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [capturing, setCapturing] = useState<"preview" | "in" | "out" | null>(null);
  const [slip, setSlip] = useState<DailyPayout | null>(null);

  const workerId = worker?.id || "";
  const details = useWorkerDetails(workerId);
  const currentWorker = worker ? { ...worker, ...details.data } : null;
  const siteId = siteOverride ?? workerSiteId(currentWorker ?? undefined);
  const { selected: site } = useSiteOptions(siteId);

  const today = localDate();
  const attendance = useDailyAttendance(workerId, today);
  const record = attendance.data;
  const clockInEvent = clockEvent(record, "in");
  const clockOutEvent = clockEvent(record, "out");
  const hasClockedIn = clockInEvent.accepted || record?.status === "clocked_in" || record?.status === "completed";
  const hasClockedOut = clockOutEvent.accepted || record?.status === "completed";

  const payouts = useAllPayouts({ worker_id: workerId, date: today }, !!workerId);
  const ownPayouts = workerId ? payouts.data?.filter((p) => p.worker_id === workerId) || [] : [];
  const payout =
    ownPayouts.find((p) => !!record?.id && p.attendance_id === record.id) ||
    ownPayouts.find((p) => !p.attendance_id);

  const clockInMutation = useClockIn();
  const clockOutMutation = useClockOut();
  const calculate = useCalculatePayout();
  const busy = !!capturing || clockInMutation.isPending || clockOutMutation.isPending;
  const ready = !!workerId && !!siteId && attendance.isSuccess;

  const preview = position ? previewGeofence(site, position.latitude, position.longitude) : null;

  const capture = async (purpose: "preview" | "in" | "out") => {
    setCapturing(purpose);
    try {
      const next = await readDevicePosition();
      setPosition(next);
      return next;
    } catch (error) {
      setPosition(null);
      toast.error(errorMessage(error, "Could not read your location."));
      return null;
    } finally {
      setCapturing(null);
    }
  };

  const selectWorker = (next: DailyWorker | null) => {
    setWorker(next);
    setSiteOverride(null);
    setSlip(null);
  };

  const submit = async (direction: "in" | "out") => {
    if (!workerId || !siteId) {
      toast.error("Select a worker and a site first.");
      return;
    }
    const current = await capture(direction);
    if (!current) return;
    const { latitude, longitude, accuracy } = current;
    const input = { workerId, siteId, location: { latitude, longitude, accuracy } };
    if (direction === "in") {
      clockInMutation.mutate(input);
      return;
    }
    clockOutMutation.mutate(input, {
      onSuccess: (data) => {
        if (canCalculatePayout(data)) {
          calculate.mutate({ workerId: input.workerId, attendanceId: data.id! }, { onSuccess: setSlip });
        }
      },
    });
  };

  const actionButton = "w-full py-3 rounded-2xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed disabled:shadow-none";
  const selectorStyle = "w-full px-3 py-2 bg-slate-800 border border-slate-700 rounded-xl text-xs font-bold text-white outline-none focus:border-blue-500";

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Worker Clock-In & Attendance Portal</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Clock events use this device's current GPS position. The server verifies it against the site boundary.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void capture("preview")}
          disabled={busy}
          className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-50"
        >
          {capturing === "preview" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Compass className="w-4 h-4 text-blue-400" />}
          <span>Check My Location</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Clock card */}
        <div className="lg:col-span-1">
          <div className="bg-slate-900 text-white rounded-[32px] p-6 shadow-2xl border-4 border-slate-800 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-600 text-white font-black flex items-center justify-center text-xs">TB</div>
                <span className="text-xs font-bold tracking-wide">TraccBOX Mobile</span>
              </div>
              <span className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${position ? "text-emerald-400 bg-emerald-950/80 border-emerald-800" : "text-slate-400 bg-slate-800 border-slate-700"}`}>
                {position ? "GPS CAPTURED" : "NO GPS YET"}
              </span>
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Worker</span>
              <WorkerPicker value={worker} onChange={selectWorker} className={selectorStyle} />
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Work Site</span>
              <SitePicker includeAll={false} showBoundary value={siteId} onChange={setSiteOverride} className={selectorStyle} />
              {site && <span className="text-[10px] text-slate-500 block">{describeSite(site)}</span>}
            </div>

            {/* Location preview */}
            <div
              className={`p-4 rounded-2xl border text-xs space-y-2 ${
                !preview
                  ? "bg-slate-800/60 border-slate-700 text-slate-300"
                  : preview.inside
                  ? "bg-emerald-950/40 border-emerald-700/60 text-emerald-200"
                  : "bg-rose-950/40 border-rose-700/60 text-rose-200"
              }`}
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                {!preview ? <MapPin className="w-5 h-5" /> : preview.inside ? <CheckCircle2 className="w-5 h-5 text-emerald-400" /> : <AlertTriangle className="w-5 h-5 text-rose-400" />}
                <span>
                  {!position
                    ? "Location not captured"
                    : !preview
                    ? "Server will check the boundary"
                    : preview.inside
                    ? "Inside Geofence Boundary"
                    : "Outside Site Boundary"}
                </span>
              </div>
              {preview?.distanceToCenter != null && (
                <div className="text-[11px] opacity-90 flex justify-between">
                  <span>Distance to center:</span>
                  <span className="font-mono font-bold">{preview.distanceToCenter} meters</span>
                </div>
              )}
              {position && (
                <div className="text-[10px] opacity-75 font-mono">
                  {position.latitude.toFixed(5)}, {position.longitude.toFixed(5)}
                  {position.accuracy != null && ` · ±${Math.round(position.accuracy)} m`}
                  {` · ${position.capturedAt.toLocaleTimeString()}`}
                </div>
              )}
            </div>

            <div className="space-y-3 pt-3 border-t border-slate-800">
              <button type="button" onClick={() => void submit("in")} disabled={!ready || busy || hasClockedIn} className={`${actionButton} bg-blue-600 hover:bg-blue-500 text-white`}>
                {capturing === "in" || clockInMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
                <span>{hasClockedIn ? "Clocked In" : "Clock In Now"}</span>
              </button>

              <button type="button" onClick={() => void submit("out")} disabled={!ready || busy || !hasClockedIn || hasClockedOut} className={`${actionButton} bg-emerald-600 hover:bg-emerald-500 text-white`}>
                {capturing === "out" || clockOutMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                <span>{hasClockedOut ? "Clock-Out Completed" : "Clock Out & Calculate Pay"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Today's attendance and earnings */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white border border-slate-200/80 rounded-2xl p-6 shadow-sm space-y-5">
            {!currentWorker ? (
              <div className="p-12 text-center text-sm text-slate-500">Select a worker to see today's attendance.</div>
            ) : (
              <>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4 border-slate-100">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Today's Worker Attendance Overview</h3>
                    <p className="text-xs text-slate-500 font-medium">
                      {[currentWorker.name || currentWorker.id, currentWorker.role, today].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200 self-start">
                    Daily Wage: {money(currentWorker.daily_wage)}
                  </span>
                </div>

                {attendance.isLoading ? (
                  <div className="flex items-center justify-center gap-2 p-8 text-xs text-slate-500"><Loader2 className="w-4 h-4 animate-spin" />Loading today's attendance…</div>
                ) : attendance.isError ? (
                  <div className="p-8 text-center text-xs space-y-2">
                    <p className="text-red-600">{errorMessage(attendance.error, "Could not load today's attendance.")}</p>
                    <button type="button" onClick={() => void attendance.refetch()} className="underline">Retry</button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {([["1. Clock-In", clockInEvent, "Not Clocked In"], ["2. Clock-Out", clockOutEvent, "Not Clocked Out"]] as const).map(([label, event, none]) => (
                      <div key={label} className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">{label}</span>
                          <StatusBadge status={event.status || (event.recorded ? undefined : "pending")} />
                        </div>
                        <div className="text-lg font-bold text-slate-900">{event.recorded ? event.time : none}</div>
                        {event.distance != null && <div className="text-[11px] text-slate-500">{event.distance} m from edge</div>}
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-5 bg-gradient-to-br from-slate-900 to-slate-800 text-white rounded-2xl shadow-lg space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Today's Calculated Earnings</span>
                    {payout && <StatusBadge status={payout.status} />}
                  </div>
                  <div className="flex items-end justify-between gap-3 flex-wrap">
                    <div>
                      <div className="text-3xl font-black text-white">{payout ? money(payout.amount) : EMPTY}</div>
                      <span className="text-xs text-slate-400 font-medium">
                        {payouts.isError
                          ? "Could not load today's payout."
                          : attendanceHours(record) != null
                          ? `${duration(attendanceHours(record))} worked today`
                          : "No completed attendance yet"}
                      </span>
                    </div>
                    {payout ? (
                      <button type="button" onClick={() => setSlip(payout)} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-md cursor-pointer">
                        <FileText className="w-4 h-4" />
                        <span>View Digital Slip</span>
                      </button>
                    ) : (
                      payouts.isSuccess && canCalculatePayout(record) && (
                        <button type="button" disabled={calculate.isPending} onClick={() => calculate.mutate({ workerId, attendanceId: record!.id! }, { onSuccess: setSlip })} className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
                          <Calculator className="w-4 h-4" />
                          <span>Calculate Pay</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <PayoutSlipModal open={!!slip} payout={slip} onClose={() => setSlip(null)} />
    </div>
  );
}
