import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import { tasksOfWorker, workerAttendance } from "@/api/supervisor-kpi/workers";
import { useWorkforce } from "./store";
import { Avatar, BASE, Empty, Panel, Pill, ProgressBar, cap, inputCls, lower, useTerms, selectCls } from "./ui";

/** Everyone the supervisors manage, with real attendance read from the daily rosters. */
const Workers: React.FC = () => {
  const w = useWorkforce();
  const T = useTerms();
  const [q, setQ] = useState("");
  const [sup, setSup] = useState("all");

  const rows = useMemo(
    () =>
      w.workers
        .filter((x) => (sup === "all" || x.supervisorId === sup) && x.name.toLowerCase().includes(q.toLowerCase()))
        .map((x) => ({ x, att: workerAttendance(x.id, w.reports), tasks: tasksOfWorker(x.id, w.tasks) })),
    [w.workers, w.reports, w.tasks, sup, q],
  );

  if (w.workers.length === 0) {
    return <Panel bodyClassName="p-0"><Empty title={`No ${lower(T.workers)} yet`} message={`${cap(T.supervisors)} add their own ${lower(T.workers)} from the mobile app, or you can add them from a ${lower(T.supervisor)}’s profile.`} action={{ label: `Go to ${lower(T.supervisors)}`, to: `${BASE}/supervisors` }} /></Panel>;
  }

  return (
    <div className="space-y-4">
      <Panel bodyClassName="p-3">
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-gray-400" />
            <input className={`${inputCls} pl-9`} placeholder={`Search ${lower(T.workers)}`} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <select className={selectCls} value={sup} onChange={(e) => setSup(e.target.value)}>
            <option value="all">All {lower(T.supervisors)}</option>
            {w.supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>
      </Panel>

      <Panel bodyClassName="p-0">
        {rows.length === 0 ? <Empty title="Nobody matches" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">{cap(T.worker)}</th>
                  <th className="px-3 py-3 text-left font-medium">{cap(T.supervisor)}</th>
                  <th className="px-3 py-3 text-left font-medium">Attendance</th>
                  <th className="px-3 py-3 text-right font-medium">Late</th>
                  <th className="px-3 py-3 text-right font-medium">Absent</th>
                  <th className="px-4 py-3 text-right font-medium">Open {lower(T.tasks)}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ x, att, tasks }) => (
                  <tr key={x.id} className="border-t border-gray-50 hover:bg-blue-50/40">
                    <td className="px-4 py-3">
                      <Link to={`${BASE}/workers/${x.id}`} className="flex items-center gap-3">
                        <Avatar name={x.name} />
                        <span className="font-medium text-gray-900">{x.name}</span>
                        {x.status === "inactive" && <Pill>Inactive</Pill>}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-xs text-gray-700">{w.supervisors.find((s) => s.id === x.supervisorId)?.name ?? "—"}</td>
                    <td className="w-48 px-3 py-3">
                      {att.rate === null ? <span className="text-xs text-gray-400">No roster yet</span> : (
                        <>
                          <ProgressBar value={att.rate} tone={att.rate >= 90 ? "green" : att.rate >= 75 ? "amber" : "red"} />
                          <div className="mt-1 text-[11px] text-gray-500">{Math.round(att.rate)}% · {att.present + att.late} of {att.days} days</div>
                        </>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right text-xs">{att.late || "—"}</td>
                    <td className={`px-3 py-3 text-right text-xs ${att.absent ? "font-semibold text-red-600" : ""}`}>{att.absent || "—"}</td>
                    <td className="px-4 py-3 text-right text-xs">{tasks.filter((t) => !["completed"].includes(t.status)).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
};

export default Workers;
