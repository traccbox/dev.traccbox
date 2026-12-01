import React, { useState } from "react";
import {
  Users,
  Search,
  Plus,
  Building2,
  Phone,
  Banknote,
  Clock,
  Eye,
} from "lucide-react";
import { useInfiniteSites, useWorkers } from "@/api/payout/hooks";
import { EMPTY, errorMessage, money, workerSiteId } from "@/api/payout/utils";
import RegisterWorkerModal from "./RegisterWorkerModal";
import WorkerDetailModal from "./WorkerDetailModal";
import SitePicker from "./SitePicker";
import StatusBadge from "./StatusBadge";
import Pagination, { usePageNumber } from "./Pagination";

export default function WorkerRegistration() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSiteId, setSelectedSiteId] = useState("");
  const [registerModalOpen, setRegisterModalOpen] = useState(false);
  const [detailWorkerId, setDetailWorkerId] = useState<string | null>(null);
  const sitesQuery = useInfiniteSites();
  const sites = sitesQuery.data?.pages.flatMap((page) => page.data) || [];

  const filters = {
    search: searchQuery || undefined,
    site_id: selectedSiteId || undefined,
  };
  const [page, setPage] = usePageNumber(JSON.stringify(filters));
  const workersQuery = useWorkers({ ...filters, page });
  const workers = workersQuery.data?.data || [];

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200/80 p-5 rounded-2xl shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-900">Same-Day Worker Registration</h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Register daily site workers immediately before work starts with assigned site and daily wage contract.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setRegisterModalOpen(true)}
          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-sm transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Register Worker Today</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search workers by name, ID, phone, role..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-slate-50 border rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <SitePicker value={selectedSiteId} onChange={setSelectedSiteId} allLabel="All Assigned Sites" className="px-3.5 py-2 bg-slate-50 border rounded-xl text-xs font-semibold text-slate-800 w-full sm:w-auto" />
      </div>

      {/* Workers Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl shadow-sm overflow-hidden">
        {workersQuery.isLoading ? (
          <div className="p-12 text-center text-xs text-slate-400">Loading daily workers...</div>
        ) : workersQuery.isError ? (
          <div className="p-12 text-center text-xs text-red-600">
            {errorMessage(workersQuery.error, "Could not load workers. Check access and try again.")}
          </div>
        ) : workers.length === 0 ? (
          <div className="p-12 text-center text-slate-400 space-y-3">
            <Users className="w-10 h-10 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-700">No workers registered for this view</p>
            <button
              type="button"
              onClick={() => setRegisterModalOpen(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-bold hover:bg-blue-700 cursor-pointer inline-block"
            >
              Register Worker Today
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Worker ID & Name</th>
                  <th className="py-3.5 px-4">Role / Trade</th>
                  <th className="py-3.5 px-4">Phone Number</th>
                  <th className="py-3.5 px-4">Assigned Site</th>
                  <th className="py-3.5 px-4">Daily Wage Rate</th>
                  <th className="py-3.5 px-4">Standard Hours</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workers.map((w) => {
                  const siteName =
                    w.site_name ||
                    (typeof w.site === "object" ? w.site?.name : undefined) ||
                    sites.find((s) => s.id === workerSiteId(w))?.name ||
                    EMPTY;

                  return (
                    <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-900">{w.name || EMPTY}</div>
                        <div className="text-[10px] font-mono text-blue-600 font-semibold">{w.staff_id || w.id}</div>
                      </td>

                      <td className="py-3.5 px-4">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 border border-slate-200">
                          {w.role || EMPTY}
                        </span>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {w.phone || EMPTY}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-800 flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400" />
                          {siteName}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-extrabold text-slate-900 flex items-center gap-1">
                          <Banknote className="w-3.5 h-3.5 text-emerald-600" />
                          {money(w.daily_wage)}
                        </div>
                        {w.daily_wage != null && w.standard_hours > 0 && (
                          <div className="text-[9px] text-slate-400">
                            {money(Math.round((w.daily_wage / w.standard_hours) * 100) / 100)}/hr
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="font-bold text-slate-800 flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5 text-blue-600" />
                          {w.standard_hours ? `${w.standard_hours} Hours` : EMPTY}
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        <StatusBadge status={w.status} />
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDetailWorkerId(w.id)}
                          className="px-2.5 py-1.5 border border-slate-200 hover:bg-slate-100 rounded-lg text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          View
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <Pagination result={workersQuery.data} page={page} onChange={setPage} />
      </div>

      <RegisterWorkerModal
        open={registerModalOpen}
        onClose={() => setRegisterModalOpen(false)}
      />
      <WorkerDetailModal workerId={detailWorkerId} onClose={() => setDetailWorkerId(null)} />
    </div>
  );
}
