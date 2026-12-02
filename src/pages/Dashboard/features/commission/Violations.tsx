import React, { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertOctagon, CheckCircle2, Radio, ShieldQuestion } from "lucide-react";
import { computeCommission, naira, percent } from "@/api/commission/calc";
import { policyFor } from "@/api/commission/sampleData";
import type { CaseStatus } from "@/api/commission/types";
import RouteCaseMap from "./RouteCaseMap";
import { useCommission } from "./store";
import {
  Avatar, CASE_META, CasePill, Empty, Panel, Pill, SeverityPill, Stat, VIOLATION_LABEL, VIOLATION_SYSTEM_ACTION, WhyBox,
  ago, areaCls, btnDanger, btnGhost, btnPrimary, mmss, selectCls, when,
} from "./ui";

type Filter = "active" | "all" | "closed";

const ACTIONS: Array<{ to: CaseStatus; label: string; style: string; needs: string }> = [
  { to: "investigating", label: "Start investigating", style: btnGhost, needs: "What are you checking first?" },
  { to: "exception_approved", label: "Approve as an exception", style: btnGhost, needs: "Why is this acceptable? (road closed, client request…)" },
  { to: "resolved", label: "Resolve, no action", style: btnGhost, needs: "What happened, and why no action is needed?" },
  { to: "escalated", label: "Escalate", style: btnGhost, needs: "Who should look at this, and why?" },
  { to: "confirmed", label: "Confirm violation", style: btnDanger, needs: "What did the investigation find?" },
];

export default function Violations() {
  const { violations, riders, config, supervisors, assignCase, setCaseStatus, addCaseNote, now, riderName } = useCommission();
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>("active");
  const [severity, setSeverity] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState<CaseStatus | null>(null);

  const list = useMemo(
    () =>
      violations
        .filter((v) => (filter === "all" ? true : filter === "active" ? CASE_META[v.status].open : !CASE_META[v.status].open))
        .filter((v) => !severity || v.severity === severity)
        .sort((a, b) => (a.severity === b.severity ? b.detectedAt.localeCompare(a.detectedAt) : a.severity === "critical" ? -1 : b.severity === "critical" ? 1 : 0)),
    [violations, filter, severity],
  );
  const selectedId = params.get("case");
  const selected = violations.find((v) => v.id === selectedId) ?? list[0];
  const select = (id: string) => { setParams({ case: id }); setNote(""); setPending(null); };

  useEffect(() => { setNote(""); setPending(null); }, [selected?.id]);

  const rider = selected ? riders.find((r) => r.id === selected.riderId) : undefined;
  const impact = useMemo(() => {
    if (!selected || !rider) return null;
    const pol = policyFor(rider, config.policies);
    const before = computeCommission(pol, rider.current);
    const after = computeCommission(pol, { ...rider.current, compliantKm: Math.max(0, rider.current.compliantKm - selected.kmAtStake) });
    return { pol, before, after, drop: before.commission - after.commission };
  }, [selected, rider, config.policies]);

  const counts = {
    active: violations.filter((v) => CASE_META[v.status].open).length,
    critical: violations.filter((v) => CASE_META[v.status].open && v.severity === "critical").length,
    live: violations.filter((v) => v.live).length,
    confirmed: violations.filter((v) => v.status === "confirmed").length,
  };

  const submit = (to: CaseStatus) => {
    if (!selected || !note.trim()) return;
    setCaseStatus(selected.id, to, note.trim());
    setNote("");
    setPending(null);
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Active cases" value={counts.active} hint="Open, investigating or escalated" />
        <Stat label="Critical" value={counts.critical} tone={counts.critical ? "bad" : "default"} hint="Need a decision today" />
        <Stat label="Happening now" value={counts.live} hint="Riders currently off route or untracked" />
        <Stat label="Confirmed" value={counts.confirmed} hint="The only cases that can affect pay" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <Panel bodyClassName="p-0" className="self-start">
          <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 p-3">
            <div role="group" aria-label="Case filter" className="inline-flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
              {([["active", "Active"], ["closed", "Closed"], ["all", "All"]] as const).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={`rounded-md px-3 py-1 ${filter === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
              ))}
            </div>
            <select aria-label="Severity" value={severity} onChange={(e) => setSeverity(e.target.value)} className={`${selectCls} h-8 text-xs`}>
              <option value="">Any severity</option><option value="critical">Critical</option><option value="warning">Warning</option><option value="info">Tracking alert</option>
            </select>
          </div>
          {list.length === 0 ? <Empty icon={<CheckCircle2 className="h-8 w-8" />} title="No cases here" hint="Nothing matches this filter." /> : (
            <ul className="max-h-[640px] divide-y divide-gray-100 overflow-y-auto">
              {list.map((v) => (
                <li key={v.id}>
                  <button type="button" onClick={() => select(v.id)} aria-current={selected?.id === v.id} className={`flex w-full items-start gap-3 px-3 py-3 text-left hover:bg-gray-50 ${selected?.id === v.id ? "bg-blue-50/60" : ""}`}>
                    <Avatar name={riderName(v.riderId)} size={32} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-medium text-gray-900">
                        {VIOLATION_LABEL[v.kind]}
                        {v.live && <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-red-600"><Radio className="h-3 w-3 animate-pulse motion-reduce:animate-none" />LIVE</span>}
                      </span>
                      <span className="block truncate text-xs text-gray-500">{riderName(v.riderId)} · {ago(v.detectedAt, now)}</span>
                      <span className="mt-1.5 flex flex-wrap gap-1"><SeverityPill severity={v.severity} /><CasePill status={v.status} /></span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {selected && rider && impact ? (
          <div className="space-y-5">
            <Panel
              title={<span className="inline-flex flex-wrap items-center gap-2">{VIOLATION_LABEL[selected.kind]} <SeverityPill severity={selected.severity} /><CasePill status={selected.status} />{selected.live && <Pill tone="red">Live</Pill>}</span>}
              subtitle={`${selected.id} · detected ${when(selected.detectedAt)} (server time) · ${VIOLATION_SYSTEM_ACTION[selected.kind]}`}
            >
              <RouteCaseMap violation={selected} corridorMeters={config.route.corridorMeters} />
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 text-xs sm:grid-cols-3">
                {[
                  ["Rider", `${rider.name} (${rider.employeeId})`],
                  ["Task", selected.taskId],
                  ["Vehicle", rider.vehicleReg],
                  ["Last known place", selected.address],
                  ["Duration", selected.durationSeconds ? mmss(selected.durationSeconds) : "Single event"],
                  ["Deviation", selected.deviationMeters ? `${selected.deviationMeters.toLocaleString()} m from the route` : "Not a path deviation"],
                ].map(([k, v]) => (
                  <div key={k}><dt className="text-gray-400">{k}</dt><dd className="mt-0.5 font-medium text-gray-800">{v}</dd></div>
                ))}
                <div>
                  <dt className="text-gray-400">Assigned to</dt>
                  <dd className="mt-0.5">
                    <select aria-label="Assign supervisor" value={selected.supervisorId ?? ""} onChange={(e) => e.target.value && assignCase(selected.id, e.target.value)} className={`${selectCls} h-8 text-xs`}>
                      <option value="">Unassigned</option>
                      {supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </dd>
                </div>
              </dl>
            </Panel>

            <Panel title="What this means for pay" subtitle="A violation never reduces pay by itself. Only a confirmed case does.">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl bg-gray-50 p-3"><div className="text-[11px] text-gray-500">Right now</div><div className="mt-0.5 font-outfit text-lg font-semibold text-emerald-700">No change</div><div className="text-[11px] text-gray-500">While the case is {CASE_META[selected.status].label.toLowerCase()}</div></div>
                <div className="rounded-xl bg-gray-50 p-3"><div className="text-[11px] text-gray-500">If confirmed: route score</div><div className="mt-0.5 font-outfit text-lg font-semibold tabular-nums">{percent(impact.before.lines[2].rate, 1)} → {percent(impact.after.lines[2].rate, 1)}</div><div className="text-[11px] text-gray-500">{selected.kmAtStake} km would stop counting</div></div>
                <div className="rounded-xl bg-gray-50 p-3"><div className="text-[11px] text-gray-500">If confirmed: commission</div><div className="mt-0.5 font-outfit text-lg font-semibold tabular-nums text-red-600">−{naira(impact.drop)}</div><div className="text-[11px] text-gray-500">{selected.severity === "critical" ? `Also uses up the bonus limit (${naira(impact.pol.standardBonus)})` : "The bonus is not affected"}</div></div>
              </div>
              {selected.kind === "gps_interruption" && <div className="mt-3"><WhyBox>Tracking gaps are logged but never penalised on their own. Distance with no usable GPS is left out of the route score, not counted as off route.</WhyBox></div>}
            </Panel>

            <Panel title="Case notes" subtitle="Everything here is kept in the audit log">
              {selected.notes.length === 0 ? <p className="text-sm text-gray-500">No notes yet. Record what you find.</p> : (
                <ol className="space-y-3">
                  {selected.notes.map((n) => (
                    <li key={n.id} className="rounded-xl bg-gray-50 px-3 py-2">
                      <div className="text-[11px] text-gray-500"><b className="text-gray-700">{n.by}</b> · {when(n.at)}</div>
                      <p className="mt-0.5 text-sm text-gray-800">{n.text}</p>
                    </li>
                  ))}
                </ol>
              )}
              <div className="mt-4 border-t border-gray-100 pt-4">
                <label htmlFor="case-note" className="mb-1 block text-xs font-medium text-gray-700">{pending ? ACTIONS.find((a) => a.to === pending)?.needs : "Add a note or the rider's explanation"}</label>
                <textarea id="case-note" rows={3} value={note} onChange={(e) => setNote(e.target.value)} className={areaCls} />
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" className={btnGhost} disabled={!note.trim() || !!pending} onClick={() => { addCaseNote(selected.id, note.trim()); setNote(""); }}>Save note</button>
                  {ACTIONS.filter((a) => a.to !== selected.status).map((a) => (
                    <button key={a.to} type="button" className={a.style} onClick={() => (pending === a.to ? submit(a.to) : setPending(a.to))} disabled={pending === a.to && !note.trim()}>
                      {pending === a.to ? `Confirm: ${a.label.toLowerCase()}` : a.to === "investigating" && !CASE_META[selected.status].open ? "Reopen" : a.label}
                    </button>
                  ))}
                  {pending && <button type="button" className={btnGhost} onClick={() => setPending(null)}>Cancel</button>}
                </div>
                {pending && !note.trim() && <p className="mt-2 text-xs text-amber-700">Write a reason first. Every decision needs one.</p>}
              </div>
            </Panel>
          </div>
        ) : (
          <Panel><Empty icon={<ShieldQuestion className="h-8 w-8" />} title="Pick a case to review" hint="You will see where it happened, what it could cost the rider, and what you can do." /></Panel>
        )}
      </div>
      <p className="flex items-center gap-1.5 text-[11px] text-gray-400"><AlertOctagon className="h-3 w-3" /> Corridor width, stop limits and GPS settings come from Pay policies.</p>
    </div>
  );
}
