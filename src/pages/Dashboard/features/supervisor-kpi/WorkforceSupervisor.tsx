import React from "react";
import { NavLink, Navigate, Route, Routes } from "react-router-dom";
import PageHeader from "@/components/dashboard/PageHeader";
import { WorkforceProvider, useWorkforce } from "./store";
import { ConfirmProvider } from "./Confirm";
import { useWorkAreaSync } from "./useWorkAreas";
import { BASE, cap } from "./ui";
import Onboarding from "./Onboarding";
import Overview from "./Overview";
import Supervisors from "./Supervisors";
import SupervisorDetail from "./SupervisorDetail";
import Tasks from "./Tasks";
import Reports from "./Reports";
import Workers from "./Workers";
import WorkerDetail from "./WorkerDetail";
import Incidents from "./Incidents";
import KpiPage from "./KpiPage";
import Payroll from "./Payroll";
import Setup from "./Setup";
import Workspaces from "./Workspaces";
import WorkspaceSwitcher from "./WorkspaceSwitcher";

const Shell: React.FC = () => {
  const { id, workspaces, config, loading, loadError, refresh } = useWorkforce();
  const T = config.terms;
  useWorkAreaSync();

  if (loading && workspaces.length === 0) return <div className="p-6 text-sm text-gray-500">Loading workforce data…</div>;
  if (loadError && workspaces.length === 0) return <div className="m-6 rounded-xl border border-red-200 bg-white p-5"><p className="text-sm text-red-700">{loadError}</p><button className="mt-3 text-sm font-medium text-blue-700" onClick={() => void refresh()}>Try again</button></div>;

  // The API supports one active workforce workspace per company.
  if (workspaces.length === 0) {
    return (
      <div className="p-4 md:p-6">
        <Onboarding />
      </div>
    );
  }

  const tabs: [string, string][] = [
    ["", "Overview"],
    ["supervisors", cap(T.supervisors)],
    ["workers", cap(T.workers)],
    ["tasks", cap(T.tasks)],
    ["reports", "Daily reports"],
    ["incidents", "Incidents"],
    ["kpi", "Scorecards"],
    ["payroll", "Payroll"],
    ["setup", "Setup"],
  ];

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Workforce & Supervisor"
        description={`Manage ${T.supervisors.toLowerCase()}, assign ${T.tasks.toLowerCase()}, review daily reports and pay on performance.`}
        crumbs={[{ label: "Workforce & Supervisor" }]}
        actions={<WorkspaceSwitcher />}
      />
      <nav className="mb-5 flex flex-wrap gap-1 border-b border-gray-100 pb-3">
        {tabs.map(([to, label]) => (
          <NavLink
            key={to || "overview"}
            end={to === ""}
            to={to ? `${BASE}/${to}` : BASE}
            className={({ isActive }) =>
              `rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${isActive ? "bg-blue-50 text-[#1658E5]" : "text-gray-600 hover:bg-gray-50"}`
            }
          >
            {label}
          </NavLink>
        ))}
      </nav>
      {/* Keyed by workspace so filters and open panels never carry across. */}
      <Routes key={id}>
        <Route index element={<Overview />} />
        <Route path="supervisors" element={<Supervisors />} />
        <Route path="supervisors/:id" element={<SupervisorDetail />} />
        <Route path="workers" element={<Workers />} />
        <Route path="workers/:id" element={<WorkerDetail />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="incidents" element={<Incidents />} />
        <Route path="reports" element={<Reports />} />
        <Route path="kpi" element={<KpiPage />} />
        <Route path="payroll" element={<Payroll />} />
        <Route path="setup" element={<Setup />} />
        <Route path="workspaces" element={<Workspaces />} />
        <Route path="*" element={<Navigate to="." replace />} />
      </Routes>
    </div>
  );
};

const WorkforceSupervisor: React.FC = () => (
  <WorkforceProvider>
    <ConfirmProvider>
      <Shell />
    </ConfirmProvider>
  </WorkforceProvider>
);

export default WorkforceSupervisor;
