import React from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import { Info } from "lucide-react";
import PageHeader from "@/components/dashboard/PageHeader";
import { CURRENT_CYCLE } from "@/api/commission/sampleData";
import { CommissionProvider, useCommission } from "./store";
import { BASE, CASE_META } from "./ui";
import Overview from "./Overview";
import Performance from "./Performance";
import RiderProfile from "./RiderProfile";
import Violations from "./Violations";
import Payments from "./Payments";
import Policies from "./Policies";
import RiderApp from "./RiderApp";
import AuditLog from "./AuditLog";

const Shell: React.FC = () => {
  const { violations, statements } = useCommission();
  const openCases = violations.filter((v) => CASE_META[v.status].open).length;
  const toApprove = statements.filter((s) => s.status === "pending_approval").length;
  const tabs: Array<[string, string, number?]> = [
    ["", "Overview"],
    ["riders", "Performance"],
    ["violations", "Route violations", openCases],
    ["payments", "Payments", toApprove],
    ["policies", "Pay policies"],
    ["rider-app", "Rider app preview"],
    ["audit", "Audit log"],
  ];

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Rider & Driver Commission"
        description="Pay riders and drivers for what they deliver: tasks done, routes followed and time kept."
        crumbs={[{ label: "Rider & Driver Commission" }]}
        actions={
          <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden />
            Weekly cycle · {CURRENT_CYCLE.label} · running
          </span>
        }
      />
      <div className="mb-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="note">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <p>
          <b>Sample data.</b> This module is not connected to the backend yet. The riders, tasks and routes below are examples, and actions you take last only until you reload the page.
        </p>
      </div>
      <nav aria-label="Commission sections" className="mb-5 flex flex-wrap gap-1 border-b border-gray-100 pb-3">
        {tabs.map(([to, label, count]) => (
          <NavLink
            key={to || "overview"}
            end={to === ""}
            to={to ? `${BASE}/${to}` : BASE}
            className={({ isActive }) =>
              `inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${isActive ? "bg-blue-50 text-[#1658E5]" : "text-gray-600 hover:bg-gray-50"}`
            }
          >
            {label}
            {count ? <span className="rounded-full bg-gray-900 px-1.5 text-[10px] font-semibold leading-4 text-white">{count}</span> : null}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Overview />} />
        <Route path="riders" element={<Performance />} />
        <Route path="riders/:id" element={<RiderProfile />} />
        <Route path="violations" element={<Violations />} />
        <Route path="payments" element={<Payments />} />
        <Route path="policies" element={<Policies />} />
        <Route path="rider-app" element={<RiderApp />} />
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
