import React, { useState } from "react";
import { FileText, Loader2, RefreshCw, X } from "lucide-react";
import { useWorkerAttendance, useWorkerDetails, useWorkerPayouts } from "@/api/payout/hooks";
import type { DailyPayout, HistoryOptions } from "@/api/payout/types";
import { attendanceHours, clockEvent, duration, EMPTY, errorMessage, money, workerSiteId } from "@/api/payout/utils";
import Pagination, { usePageNumber } from "./Pagination";
import StatusBadge from "./StatusBadge";
import PayoutSlipModal from "./PayoutSlipModal";
import { useSiteOptions } from "./SitePicker";

type Tab = "profile" | "attendance" | "payouts";

interface Props {
  workerId: string | null;
  onClose: () => void;
}

export default function WorkerDetailModal({ workerId, onClose }: Props) {
  if (!workerId) return null;
  return <WorkerDetail key={workerId} workerId={workerId} onClose={onClose} />;
}

function QueryState({ query, empty, children }: { query: { isLoading: boolean; isError: boolean; error: unknown; refetch: () => unknown }; empty?: string | false; children: React.ReactNode }) {
  if (query.isLoading) {
    return <div className="flex items-center justify-center gap-2 p-10 text-slate-500"><Loader2 className="w-4 h-4 animate-spin" />Loading…</div>;
  }
  if (query.isError) {
    return (
      <div className="p-10 text-center space-y-2">
        <p className="text-red-600">{errorMessage(query.error, "Could not load this information.")}</p>
        <button type="button" onClick={() => void query.refetch()} className="inline-flex items-center gap-1 underline"><RefreshCw className="w-3 h-3" />Retry</button>
      </div>
    );
  }
  if (empty) return <div className="p-10 text-center text-slate-500">{empty}</div>;
  return <>{children}</>;
}

function WorkerDetail({ workerId, onClose }: { workerId: string; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>("profile");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const worker = useWorkerDetails(workerId);
  const title = worker.data?.name || workerId;

  return (
    <div className="fixed inset-0 !m-0 z-[105] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-label="Worker details" className="bg-white rounded-3xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 text-xs">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="min-w-0">
            <h3 className="font-bold text-base truncate">{title}</h3>
            <p className="text-[11px] text-slate-400 font-mono truncate">{worker.data?.staff_id || workerId}</p>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer"><X className="w-5 h-5" /></button>
        </div>

        <div role="tablist" className="flex items-center gap-2 px-6 py-3 border-b border-slate-100 overflow-x-auto">
          {([["profile", "Profile"], ["attendance", "Attendance History"], ["payouts", "Payout History"]] as const).map(([id, text]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`px-3 py-1.5 rounded-xl font-bold whitespace-nowrap cursor-pointer ${tab === id ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>{text}</button>
          ))}
        </div>

        {tab !== "profile" && (
          <div className="flex items-center gap-3 flex-wrap px-6 py-3 border-b border-slate-100">
            <label className="flex items-center gap-1 font-bold text-slate-500">From:
              <input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} className="px-2 py-1 bg-slate-50 border rounded-lg text-slate-800" />
            </label>
            <label className="flex items-center gap-1 font-bold text-slate-500">To:
              <input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} className="px-2 py-1 bg-slate-50 border rounded-lg text-slate-800" />
            </label>
            {(from || to) && <button type="button" onClick={() => { setFrom(""); setTo(""); }} className="underline text-slate-500">Clear dates</button>}
          </div>
        )}

        <div className="overflow-y-auto">
          {tab === "profile" && <Profile query={worker} />}
          {tab === "attendance" && <AttendanceHistory workerId={workerId} range={{ from: from || undefined, to: to || undefined }} />}
          {tab === "payouts" && <PayoutHistory workerId={workerId} range={{ from: from || undefined, to: to || undefined }} />}
        </div>
      </div>
    </div>
  );
}

function Profile({ query }: { query: ReturnType<typeof useWorkerDetails> }) {
  const worker = query.data;
  const siteId = workerSiteId(worker);
  const { selected: site } = useSiteOptions(siteId);
  const siteName = worker?.site_name || (typeof worker?.site === "object" ? worker.site?.name : undefined) || site?.name || siteId;
  const fields: Array<[string, React.ReactNode]> = [
    ["Role", worker?.role],
    ["Phone", worker?.phone],
    ["Email", worker?.email],
    ["Assigned site", siteName],
    ["Daily wage", money(worker?.daily_wage)],
    ["Standard hours", worker?.standard_hours],
    ["Payment method", worker?.payment_method],
    ["Bank", worker?.bank_name],
    ["Account number", worker?.account_number],
    ["Account name", worker?.account_name],
    ["Registered", worker?.registered_at ? new Date(worker.registered_at).toLocaleString() : undefined],
    ["Status", <StatusBadge status={worker?.status} />],
  ];
  return (
    <QueryState query={query} empty={!worker && "Worker not found."}>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-6">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</dt>
            <dd className="mt-1 text-sm font-semibold text-slate-900 break-words">{value || EMPTY}</dd>
          </div>
        ))}
      </dl>
    </QueryState>
  );
}

const th = "py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-slate-500";

function AttendanceHistory({ workerId, range }: { workerId: string; range: HistoryOptions }) {
  const [page, setPage] = usePageNumber(JSON.stringify(range));
  const query = useWorkerAttendance(workerId, { ...range, page });
  const rows = query.data?.data || [];
  return (
    <QueryState query={query} empty={!rows.length && "No attendance records in this period."}>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50"><tr>{["Date", "Site", "Clock In", "Clock Out", "Hours"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((a) => {
              const clockIn = clockEvent(a, "in");
              const clockOut = clockEvent(a, "out");
              return (
                <tr key={a.id || a.date}>
                  <td className="py-3 px-4 font-semibold">{a.date}</td>
                  <td className="py-3 px-4">{a.site_name || a.site_id || EMPTY}</td>
                  <td className="py-3 px-4"><div className="font-semibold">{clockIn.time}</div><StatusBadge status={clockIn.status} /></td>
                  <td className="py-3 px-4"><div className="font-semibold">{clockOut.time}</div><StatusBadge status={clockOut.status} /></td>
                  <td className="py-3 px-4">{duration(attendanceHours(a))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination result={query.data} page={page} onChange={setPage} />
    </QueryState>
  );
}

function PayoutHistory({ workerId, range }: { workerId: string; range: HistoryOptions }) {
  const [page, setPage] = usePageNumber(JSON.stringify(range));
  const query = useWorkerPayouts(workerId, { ...range, page });
  const rows = query.data?.data || [];
  const [slip, setSlip] = useState<DailyPayout | null>(null);
  return (
    <QueryState query={query} empty={!rows.length && "No payouts in this period."}>
      <div className="overflow-x-auto">
        <table className="w-full text-left">
          <thead className="bg-slate-50"><tr>{["Date", "Reference", "Hours", "Amount", "Status", "Slip"].map((h) => <th key={h} className={th}>{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.id}>
                <td className="py-3 px-4 font-semibold">{p.date}</td>
                <td className="py-3 px-4 font-mono">{p.reference || EMPTY}</td>
                <td className="py-3 px-4">{duration(p.hours_worked)}</td>
                <td className="py-3 px-4 font-bold">{money(p.amount)}</td>
                <td className="py-3 px-4"><StatusBadge status={p.status} /></td>
                <td className="py-3 px-4">
                  <button type="button" aria-label={`View slip ${p.reference || p.date}`} onClick={() => setSlip(p)} className="p-1.5 border border-slate-200 hover:bg-slate-100 rounded-lg cursor-pointer"><FileText className="w-4 h-4 text-blue-600" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination result={query.data} page={page} onChange={setPage} />
      <PayoutSlipModal open={!!slip} payout={slip} onClose={() => setSlip(null)} />
    </QueryState>
  );
}
