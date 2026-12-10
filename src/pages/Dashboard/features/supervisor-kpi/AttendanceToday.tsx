import React from "react";
import { ymd } from "@/api/supervisor-kpi/dates";
import { displayStatus, summariseDay } from "@/api/supervisor-kpi/attendance";
import { useWorkforce } from "./store";
import { AttendanceDisplayPill, Empty, Panel, SOURCE_LABEL, fmtTime, lower, useTerms } from "./ui";

/** Who has reported today, who is late and who has not turned up. Marks come from clock-ins and supervisor entries. */
const AttendanceToday: React.FC = () => {
  const w = useWorkforce();
  const T = useTerms();
  const today = ymd(new Date());
  const reports = w.reports.filter((r) => r.reportDate === today && r.reviewStatus !== "returned");
  const marks = reports.flatMap((r) => r.attendance ?? []);
  const assigned = w.workers.filter((x) => x.status === "active").length;
  const day = summariseDay(marks, assigned);
  const name = (id: string) => w.workers.find((x) => x.id === id)?.name ?? "Removed";

  const tiles: [string, number, string][] = [
    ["Present", day.present, "text-emerald-700"],
    ["Late", day.late, "text-amber-700"],
    ["Absent", day.absent, "text-red-600"],
    ["Clocked out", day.clockedOut, "text-gray-700"],
    ["Not reported", day.notReported, "text-gray-500"],
  ];
  const exceptions = marks.filter((m) => m.status !== "present" || m.source === "manual");

  return (
    <Panel
      title="Attendance today"
      subtitle={`Late means after ${w.config.attendance.shiftStart} plus ${w.config.attendance.graceMinutes} minutes`}
      bodyClassName="space-y-4 p-4"
    >
      {assigned === 0 ? (
        <Empty title={`No ${lower(T.workers)} yet`} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            {tiles.map(([label, n, tone]) => (
              <div key={label} className="rounded-xl border border-gray-100 p-3">
                <div className="text-[11px] text-gray-500">{label}</div>
                <div className={`mt-1 text-xl font-semibold ${tone}`}>{n}</div>
              </div>
            ))}
          </div>
          {exceptions.length > 0 ? (
            <ul className="divide-y divide-gray-50 rounded-xl border border-gray-100">
              {exceptions.map((m) => (
                <li key={m.workerId} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-xs">
                  <span className="font-medium text-gray-800">{name(m.workerId)}</span>
                  <AttendanceDisplayPill status={displayStatus(m)} />
                  {m.clockIn && <span className="text-gray-500">in {fmtTime(m.clockIn)}</span>}
                  {m.source === "manual" && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-800">{SOURCE_LABEL.manual}: {m.reason}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-gray-500">No exceptions today.</p>
          )}
        </>
      )}
    </Panel>
  );
};

export default AttendanceToday;
