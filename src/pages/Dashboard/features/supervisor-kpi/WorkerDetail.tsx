import React from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { creditedTo } from "@/api/supervisor-kpi/accountability";
import { tasksOfWorker, workerAttendance } from "@/api/supervisor-kpi/workers";
import { workerPerformance } from "@/api/supervisor-kpi/client";
import { useWorkforce } from "./store";
import { AttendancePill, Avatar, BASE, Empty, Panel, ProgressBar, StatTile, TaskStatusPill, cap, fmtDate, lower, useTerms } from "./ui";

const WorkerDetail: React.FC = () => {
  const { id } = useParams();
  const w = useWorkforce();
  const T = useTerms();
  const worker = w.workers.find((x) => x.id === id);
  const performanceQuery = useQuery({
    queryKey: ["workforce-supervisor", "worker-performance", id, w.period],
    enabled: !!id,
    queryFn: () => workerPerformance(id!, w.period),
  });

  if (!worker) {
    return <Panel bodyClassName="p-0"><Empty title={`${cap(T.worker)} not found`} action={{ label: `All ${lower(T.workers)}`, to: `${BASE}/workers` }} /></Panel>;
  }
  const att = workerAttendance(worker.id, w.reports);
  const performance = performanceQuery.data;
  const onTeam = tasksOfWorker(worker.id, w.tasks);
  // Jobs the supervisor did themselves are not this person's work.
  const tasks = onTeam.filter((t) => creditedTo(worker.id, t));
  const supervisorDid = onTeam.length - tasks.length;
  const sup = w.supervisors.find((s) => s.id === worker.supervisorId);
  const loc = w.locations.find((l) => l.id === worker.locationId);
  const done = tasks.filter((t) => t.status === "completed").length;

  return (
    <div className="space-y-5">
      <Link to={`${BASE}/workers`} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800"><ArrowLeft className="h-4 w-4" /> All {lower(T.workers)}</Link>
      <div className="flex items-center gap-4">
        <span className="scale-125"><Avatar name={worker.name} /></span>
        <div>
          <h2 className="text-lg font-semibold text-gray-900">{worker.name}</h2>
          <p className="text-xs text-gray-500">
            {sup ? <>Works for <Link className="font-medium text-[#1658E5]" to={`${BASE}/supervisors/${sup.id}`}>{sup.name}</Link></> : "No supervisor"}
            {loc && <> · {loc.name}</>}{worker.phone && <> · {worker.phone}</>}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Attendance" value={performance ? `${Math.round(performance.attendance.punctualityRate)}%` : att.rate === null ? "—" : `${Math.round(att.rate)}%`} tone={att.rate === null ? "default" : att.rate >= 90 ? "good" : att.rate >= 75 ? "warn" : "bad"} hint={performance ? `${performance.attendance.present + performance.attendance.late} of ${performance.attendance.daysExpected} expected days` : att.days ? `${att.present + att.late} of ${att.days} marked days` : "No roster yet"} />
        <StatTile label="Late" value={performance?.attendance.late ?? att.late} tone={(performance?.attendance.late ?? att.late) > 2 ? "warn" : "default"} />
        <StatTile label="Absent" value={performance?.attendance.absent ?? att.absent} tone={(performance?.attendance.absent ?? att.absent) > 1 ? "bad" : "default"} />
        <StatTile label={`${cap(T.tasks)} done`} value={performance ? `${performance.tasks.completed}/${performance.tasks.assigned}` : `${done}/${tasks.length}`} hint={performance ? `${performance.tasks.onTime} on time · ${performance.tasks.rework} rework` : supervisorDid ? `${supervisorDid} done by the supervisor, not counted` : "Where they were on the team"} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title="Attendance history" subtitle="From each daily roster" bodyClassName="p-0">
          {att.history.length === 0 ? <Empty title="No attendance marked yet" message={`Rosters appear when the ${lower(T.supervisor)} files a daily report that lists their team.`} /> : (
            <ul className="max-h-80 divide-y divide-gray-50 overflow-y-auto">
              {att.history.map((h) => (
                <li key={h.date} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span className="text-gray-700">{new Date(`${h.date}T12:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short" })}</span>
                  <AttendancePill status={h.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title={cap(T.tasks)} bodyClassName="p-0">
          {tasks.length === 0 ? <Empty title={`No ${lower(T.tasks)} yet`} /> : (
            <ul className="max-h-80 divide-y divide-gray-50 overflow-y-auto">
              {tasks.map((t) => (
                <li key={t.id} className="space-y-1.5 px-4 py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-2"><span className="truncate font-medium text-gray-900">{t.title}</span><TaskStatusPill status={t.status} /></div>
                  <ProgressBar value={t.targetQuantity ? (t.submittedOutput / t.targetQuantity) * 100 : 0} tone={t.status === "completed" ? "green" : "blue"} />
                  <div className="text-[11px] text-gray-500">{t.submittedOutput}/{t.targetQuantity} {t.unit} · due {fmtDate(t.dueAt)}</div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
      <p className="text-xs text-gray-500">Output is recorded per task by the {lower(T.supervisor)}, not per person, so this page shows the tasks they were part of rather than an individual score.</p>
    </div>
  );
};

export default WorkerDetail;
