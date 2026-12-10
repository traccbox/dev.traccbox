import React from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Info, History, Plug } from "lucide-react";
import PageHeader from "@/components/dashboard/PageHeader";
import { CURRENT_CYCLE } from "@/api/commission/sampleData";
import { CommissionProvider, useCommission } from "./store";
import { BASE, CASE_META } from "./ui";
import Riders from "./Riders";
import RiderProfile from "./RiderProfile";
import Violations from "./Violations";
import Payments from "./Payments";
import PayPlans from "./PayPlans";
import AuditLog from "./AuditLog";
import Sources from "./Sources";

const Shell: React.FC = () => {
  const { violations, statements } = useCommission();
  const openCases = violations.filter((v) => CASE_META[v.status].open).length;
  const toAct = statements.filter((s) => ["awaiting_verification", "pending_approval", "approved"].includes(s.status)).length;
  const tabs: Array<[string, string, number?]> = [
    ["riders", "Riders"],
    ["plans", "Pay plans"],
    ["payments", "Weekly pay", toAct],
    ["violations", "Route issues", openCases],
  ];
  const side = "inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-gray-500 hover:bg-gray-50 hover:text-gray-800";

  return (
    <div className="min-h-full bg-gradient-to-b from-slate-50 via-white to-white p-4 md:p-6">
      <PageHeader
        title="Riders & Commission"
        description="Sales reps who earn commission for the work they do."
        crumbs={[{ label: "Riders & Commission" }]}
        actions={
          <>
            <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600">
              <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
              This week: {CURRENT_CYCLE.label}
            </span>
          </>
        }
      />
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm" role="note">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p><b>Sample data.</b> This is not connected to the backend yet. The riders, tasks and routes are examples, and what you do here lasts only until you reload.</p>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="Commission sections" className="flex flex-wrap gap-1 rounded-2xl border border-gray-100 bg-white p-1.5 shadow-[0_1px_2px_rgba(16,24,40,0.06),0_6px_16px_-4px_rgba(16,24,40,0.10)]">
          {tabs.map(([to, label, count]) => (
            <NavLink
              key={to}
              to={`${BASE}/${to}`}
              className={({ isActive }) =>
                `inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-medium transition-all ${isActive ? "bg-gradient-to-b from-[#2a6cf0] to-[#1658E5] text-white shadow-md shadow-blue-600/30" : "text-gray-600 hover:bg-gray-50"}`
              }
            >
              {label}
              {count ? <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-bold leading-4 text-gray-900">{count}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-1">
          <NavLink to={`${BASE}/sources`} className={side}><Plug className="h-3.5 w-3.5" />Data sources</NavLink>
          <NavLink to={`${BASE}/audit`} className={side}><History className="h-3.5 w-3.5" />History</NavLink>
        </div>
      </div>
      <Routes>
        <Route index element={<Navigate to="riders" replace />} />
        <Route path="riders" element={<Riders />} />
        <Route path="riders/:id" element={<RiderProfile />} />
        <Route path="violations" element={<Violations />} />
        <Route path="payments" element={<Payments />} />
        <Route path="plans" element={<PayPlans />} />
        <Route path="policies" element={<Navigate to="../plans" replace />} />
        <Route path="sources" element={<Sources />} />
        <Route path="audit" element={<AuditLog />} />
        <Route path="*" element={<Navigate to="." replace />} />
      </Routes>
    </div>
  );
};

const CommissionFeature: React.FC = () => (
  <CommissionProvider>
    <Shell />
  </CommissionProvider>
);

export default CommissionFeature;
