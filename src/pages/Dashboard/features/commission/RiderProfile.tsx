import React, { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, CircleHelp, X } from "lucide-react";
import { KPI_META, naira, percent, planMax } from "@/api/commission/calc";
import { CURRENT_CYCLE, PAYMENT_HISTORY, PREVIOUS_CYCLE, SUPERVISORS, TASKS, policyFor } from "@/api/commission/sampleData";
import type { RiderTask } from "@/api/commission/types";
import { statementTotal, useCommission } from "./store";
import {
  Avatar, BASE, CasePill, CommissionTape, Empty, KpiGlyph, Money, PayBar, PaymentPill, Panel, Pill,
  ScoreRing, SeverityPill, VIOLATION_LABEL, WhyBox, ago, day, scoreBand, when,
} from "./ui";

const OUTCOME: Record<RiderTask["outcome"], { label: string; tone: "green" | "red" | "gray" | "amber" }> = {
  verified: { label: "Verified", tone: "green" },
  rejected: { label: "Not verified", tone: "red" },
  pending: { label: "In progress", tone: "amber" },
  cancelled: { label: "Excluded", tone: "gray" },
};
const CATEGORY_LABEL = { motorcycle: "Motorcycle rider", van: "Delivery van driver", truck: "Truck driver" } as const;

export default function RiderProfile() {
  const { id } = useParams();
  const { riders, evals, statements, violations, config, supervisors, now } = useCommission();
  const rider = riders.find((r) => r.id === id);
  const [tab, setTab] = useState<"tasks" | "routes" | "payments">("tasks");
  const [taskFilter, setTaskFilter] = useState<"all" | "original" | "additional" | "attention">("all");

  if (!rider) {
    return <Panel><Empty title="We couldn't find that rider" hint="They may have been removed. Go back to the list." /></Panel>;
  }
  const e = evals[rider.id].current;
  const policy = policyFor(rider, config.policies);
  const supervisor = supervisors.find((s) => s.id === rider.supervisorId) ?? SUPERVISORS[0];
  const band = scoreBand(e.score);
  const tasks = (TASKS[rider.id] ?? []).filter((t) => {
    if (taskFilter === "original" || taskFilter === "additional") return t.kind === taskFilter;
    if (taskFilter === "attention") return t.outcome === "rejected" || (t.outcome === "verified" && t.onTime === false);
    return true;
  });
  const cases = violations.filter((v) => v.riderId === rider.id);
  const myStatements = statements.filter((s) => s.riderId === rider.id);
  const maxDay = Math.max(...rider.weekly, 1);

  return (
    <div className="space-y-5">
      <Link to={`${BASE}/riders`} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-[#1658E5]">
        <ArrowLeft className="h-4 w-4" /> All people
      </Link>

      <Panel bodyClassName="p-5">
        <div className="flex flex-wrap items-start gap-5">
          <Avatar name={rider.name} size={56} />
          <div className="min-w-[220px] flex-1">
            <h2 className="font-outfit text-xl font-semibold text-gray-900">{rider.name}</h2>
            <p className="mt-0.5 text-sm text-gray-500">{rider.employeeId} · {CATEGORY_LABEL[rider.category]} · {rider.vehicleReg}</p>
            <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2 text-xs sm:grid-cols-4">
              {[["Supervisor", supervisor.name], ["Location", rider.location], ["Client", rider.client], ["Joined", day(`${rider.joinedAt}T00:00:00Z`) + " " + rider.joinedAt.slice(0, 4)]].map(([k, v]) => (
                <div key={k}><dt className="text-gray-400">{k}</dt><dd className="font-medium text-gray-800">{v}</dd></div>
              ))}
            </dl>
          </div>
          <div className="flex items-center gap-4">
            <ScoreRing score={e.score} size={76} showBand />
            <div className="text-xs text-gray-500">
              <div className="font-medium text-gray-900">{band.label}</div>
              Score this cycle, so far
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel title="Earned this cycle, so far" subtitle={`${CURRENT_CYCLE.label} · ${rider.workingDays} days worked · provisional until the cycle closes`} className="lg:col-span-3">
          <div className="flex items-end justify-between gap-4">
            <Money value={e.pay.total} className="text-4xl font-semibold text-gray-900" />
            <div className="text-right text-xs text-gray-500">
              <div>{naira(e.pay.commission)} of {naira(planMax(policy.amounts))} commission</div>
              <div>Earned so far: {percent(e.score / 100)}</div>
            </div>
          </div>
          <div className="mt-4">
            <PayBar base={e.pay.base} bonus={e.pay.bonus} commission={e.pay.commission} pendingBonus={policy.standardBonus - e.pay.bonus} />
          </div>
          <div className="mt-5 border-t border-gray-100 pt-4">
            <div className="mb-2 text-xs font-medium text-gray-500">Commission earned each day, last 7 days</div>
            <div className="flex h-20 items-end gap-1.5" role="img" aria-label={`Daily commission: ${rider.weekly.map(naira).join(", ")}`}>
              {rider.weekly.map((v, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                  <div className="w-full rounded-t-[4px] bg-[#1658E5]/80" style={{ height: `${(v / maxDay) * 100}%`, minHeight: 4 }} title={naira(v)} />
                  <span className="text-[10px] text-gray-400">{["Tue", "Wed", "Thu", "Fri", "Sat", "Sun", "Mon"][i]}</span>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        <Panel title="Standard bonus" subtitle={`${naira(policy.standardBonus)} if every condition is met`} className="lg:col-span-2">
          <ul className="space-y-2.5">
            {e.eligibility.checks.map((c) => (
              <li key={c.id} className="flex items-start gap-2.5">
                <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${c.pass ? "bg-emerald-100 text-emerald-700" : "bg-amber-100 text-amber-700"}`}>
                  {c.pass ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                </span>
                <span className="text-sm">
                  <span className="font-medium text-gray-900">{c.label}</span>
                  <span className="block text-xs text-gray-500">Needs {c.need}. Has {c.have}.</span>
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-4">
            <WhyBox>Mid-cycle, task and day targets are prorated by the days worked. The bonus is confirmed when the cycle closes.</WhyBox>
          </div>
        </Panel>
      </div>

      <Panel title="Why this number?" subtitle="Each KPI pays its share of the commission pool, in proportion to how much the rider achieved">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-xs text-gray-500">
              <tr><th className="pb-2 font-medium">KPI</th><th className="pb-2 font-medium">What was measured</th><th className="pb-2 font-medium">Achieved</th><th className="pb-2 font-medium">Calculation</th><th className="pb-2 text-right font-medium">Earned</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {e.lines.map((l) => (
                <tr key={l.key}>
                  <td className="py-3 pr-3">
                    <span className="inline-flex items-center gap-2 font-medium text-gray-900"><KpiGlyph k={l.key} />{KPI_META[l.key].short}</span>
                    <span className="block text-[11px] text-gray-400">up to {naira(l.configured)} a week</span>
                  </td>
                  <td className="py-3 pr-3 text-xs text-gray-600">{l.explain}</td>
                  <td className="py-3 pr-3">
                    <span className="font-outfit font-semibold tabular-nums">{percent(l.rate)}</span>
                    <div className="mt-1 h-1.5 w-24 overflow-hidden rounded bg-gray-100"><div className="h-full rounded" style={{ width: `${l.creditedRate * 100}%`, background: KPI_META[l.key].color }} /></div>
                  </td>
                  <td className="py-3 pr-3 text-xs tabular-nums text-gray-600">{naira(l.max)} × {percent(l.creditedRate)} </td>
                  <td className="py-3 text-right"><Money value={l.earned} className="font-semibold text-gray-900" /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-200">
                <td colSpan={4} className="pt-3 text-sm font-medium text-gray-900">Commission earned</td>
                <td className="pt-3 text-right"><Money value={e.commission} className="text-base font-semibold text-gray-900" /></td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="mt-3"><CommissionTape lines={e.lines} size="lg" labels /></div>
      </Panel>

      <div role="tablist" aria-label="Rider history" className="flex gap-1 border-b border-gray-100">
        {([["tasks", "Tasks"], ["routes", `Routes and violations (${cases.length})`], ["payments", "Payments"]] as const).map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === k ? "border-[#1658E5] text-[#1658E5]" : "border-transparent text-gray-500 hover:text-gray-800"}`}>{l}</button>
        ))}
      </div>

      {tab === "tasks" && (
        <Panel bodyClassName="p-0" title="Recent tasks" subtitle="Only verified tasks earn commission. These come from Manage tasks." actions={
          <div className="flex flex-wrap items-center gap-2"><Link to="/dashboard/field-reps/create-tasks" className="text-xs font-medium text-[#1658E5] hover:underline">Give {rider.name.split(" ")[0]} a task</Link><div role="group" aria-label="Filter tasks" className="inline-flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            {([["all", "All"], ["original", "Assigned"], ["additional", "Additional"], ["attention", "Needs a look"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={taskFilter === k} onClick={() => setTaskFilter(k)} className={`rounded-md px-2.5 py-1 ${taskFilter === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
            ))}
          </div></div>
        }>
          {tasks.length === 0 ? <Empty title="No tasks match this filter" /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-gray-100 text-xs text-gray-500"><tr><th className="px-4 py-2 font-medium">Task</th><th className="py-2 font-medium">Type</th><th className="py-2 font-medium">Result</th><th className="py-2 font-medium">Proof</th><th className="py-2 font-medium">Time taken</th><th className="px-4 py-2 text-right font-medium">Distance</th></tr></thead>
                <tbody className="divide-y divide-gray-50">
                  {tasks.slice(0, 14).map((t) => {
                    const o = OUTCOME[t.outcome];
                    return (
                      <tr key={t.id} title={t.note}>
                        <td className="px-4 py-2.5"><span className="font-medium text-gray-900">{t.title}</span><span className="block text-[11px] text-gray-400">{t.id} · {when(t.at)}</span></td>
                        <td className="py-2.5"><Pill tone={t.kind === "additional" ? "amber" : "blue"}>{t.kind === "additional" ? "Additional" : "Assigned"}</Pill></td>
                        <td className="py-2.5"><Pill tone={o.tone}>{o.label}</Pill>{t.note && <span className="mt-0.5 block max-w-[220px] truncate text-[11px] text-gray-500">{t.note}</span>}</td>
                        <td className="py-2.5 text-xs capitalize text-gray-600">{t.evidence ?? "—"}</td>
                        <td className="py-2.5 text-xs tabular-nums text-gray-600">{t.actualMin ? <>{t.actualMin} of {t.expectedMin} min {t.onTime ? <span className="text-emerald-700">· on time</span> : <span className="text-amber-700">· late</span>}</> : `${t.expectedMin} min allowed`}</td>
                        <td className="px-4 py-2.5 text-right text-xs tabular-nums text-gray-600">{t.km} km</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      )}

      {tab === "routes" && (
        <div className="grid gap-5 md:grid-cols-2">
          <Panel title="Route compliance by cycle" subtitle="Distance driven inside the approved corridor">
            {[["This cycle, so far", rider.current], [PREVIOUS_CYCLE.label, rider.previous]].map(([label, i]) => {
              const k = i as typeof rider.current;
              const rate = k.monitoredKm ? k.compliantKm / k.monitoredKm : 0;
              return (
                <div key={label as string} className="mb-4 last:mb-0">
                  <div className="flex justify-between text-sm"><span className="text-gray-700">{label as string}</span><span className="font-outfit font-semibold tabular-nums">{percent(rate, 1)}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded bg-gray-100"><div className="h-full rounded" style={{ width: `${rate * 100}%`, background: KPI_META.route.color }} /></div>
                  <div className="mt-1 text-[11px] text-gray-500">{k.compliantKm.toFixed(1)} of {k.monitoredKm.toFixed(1)} km</div>
                </div>
              );
            })}
          </Panel>
          <Panel title="Violations" bodyClassName="p-0">
            {cases.length === 0 ? <Empty title="No violations on record" hint="A clean route record helps the route score and the bonus." /> : (
              <ul className="divide-y divide-gray-100">
                {cases.map((v) => (
                  <li key={v.id}>
                    <Link to={`${BASE}/violations?case=${v.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium text-gray-900">{VIOLATION_LABEL[v.kind]}</div>
                        <div className="text-xs text-gray-500">{v.id} · {ago(v.detectedAt, now)}</div>
                      </div>
                      <SeverityPill severity={v.severity} />
                      <CasePill status={v.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      )}

      {tab === "payments" && (
        <Panel title="Payment history" bodyClassName="p-0">
          <ul className="divide-y divide-gray-100 text-sm">
            <li className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1"><div className="font-medium text-gray-900">{CURRENT_CYCLE.label}</div><div className="text-xs text-gray-500">Running cycle · provisional</div></div>
              <PaymentPill status="accumulating" /> <Money value={e.pay.total} className="w-24 text-right font-semibold" />
            </li>
            {myStatements.map((s) => (
              <li key={s.id}>
                <Link to={`${BASE}/payments?statement=${s.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-gray-50">
                  <div className="min-w-0 flex-1"><div className="font-medium text-gray-900">{PREVIOUS_CYCLE.label}</div><div className="text-xs text-gray-500">{s.reference}</div></div>
                  <PaymentPill status={s.status} /> <Money value={statementTotal(s)} className="w-24 text-right font-semibold" />
                </Link>
              </li>
            ))}
            {(PAYMENT_HISTORY[rider.id] ?? []).map((h) => (
              <li key={h.reference} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1"><div className="font-medium text-gray-900">{day(`${h.periodStart}T00:00:00Z`)} – {day(`${h.periodEnd}T00:00:00Z`)}</div><div className="text-xs text-gray-500">{h.reference}</div></div>
                <PaymentPill status="paid" /> <Money value={h.total} className="w-24 text-right font-semibold" />
              </li>
            ))}
          </ul>
        </Panel>
      )}
      <p className="flex items-center gap-1.5 text-[11px] text-gray-400"><CircleHelp className="h-3 w-3" /> Figures follow the {policy.name.toLowerCase()} policy. Change it under Pay policies.</p>
    </div>
  );
}

