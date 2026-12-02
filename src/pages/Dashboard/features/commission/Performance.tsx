import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { naira } from "@/api/commission/calc";
import { CLIENTS, LOCATIONS, policyFor } from "@/api/commission/sampleData";
import type { VehicleCategory } from "@/api/commission/types";
import { useCommission } from "./store";
import { Avatar, BASE, CommissionTape, Empty, KpiLegend, Panel, Pill, ScoreRing, inputCls, scoreBand, selectCls } from "./ui";

const CATEGORY_LABEL: Record<VehicleCategory, string> = { motorcycle: "Motorcycle", van: "Van", truck: "Truck" };
const PAGE = 10;

export default function Performance() {
  const { riders, evals, supervisors, config } = useCommission();
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState<"current" | "previous">("current");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("");
  const [supervisor, setSupervisor] = useState("");
  const [location, setLocation] = useState("");
  const [client, setClient] = useState("");
  const [sort, setSort] = useState<"score" | "commission" | "name">("score");
  const [page, setPage] = useState(1);
  const band = params.get("band") ?? "";

  const rows = useMemo(() => {
    const list = riders
      .filter((r) => !q || `${r.name} ${r.employeeId} ${r.vehicleReg}`.toLowerCase().includes(q.toLowerCase()))
      .filter((r) => !category || r.category === category)
      .filter((r) => !supervisor || r.supervisorId === supervisor)
      .filter((r) => !location || r.location === location)
      .filter((r) => !client || r.client === client)
      .filter((r) => !band || scoreBand(evals[r.id][period].score).label === "Needs coaching");
    const by = (r: (typeof riders)[0]) => evals[r.id][period];
    return list.sort((a, b) =>
      sort === "name" ? a.name.localeCompare(b.name) : sort === "commission" ? by(b).pay.commission - by(a).pay.commission : by(b).score - by(a).score,
    );
  }, [riders, evals, period, q, category, supervisor, location, client, sort, band]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const current = Math.min(page, pages);
  const shown = rows.slice((current - 1) * PAGE, current * PAGE);
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <div className="space-y-4">
      <Panel bodyClassName="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => reset(setQ)(e.target.value)} placeholder="Search by name, employee ID or plate" aria-label="Search riders" className={`${inputCls} pl-9`} />
          </div>
          {[
            { v: category, set: setCategory, label: "All vehicles", name: "Vehicle", opts: (Object.keys(CATEGORY_LABEL) as VehicleCategory[]).map((c) => [c, CATEGORY_LABEL[c]]) },
            { v: supervisor, set: setSupervisor, label: "All supervisors", name: "Supervisor", opts: supervisors.map((s) => [s.id, s.name]) },
            { v: location, set: setLocation, label: "All locations", name: "Location", opts: LOCATIONS.map((l) => [l, l]) },
            { v: client, set: setClient, label: "All clients", name: "Client", opts: CLIENTS.map((c) => [c, c]) },
          ].map((f) => (
            <select key={f.name} aria-label={f.name} value={f.v} onChange={(e) => reset(f.set)(e.target.value)} className={selectCls}>
              <option value="">{f.label}</option>
              {f.opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ))}
          <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className={selectCls}>
            <option value="score">Highest score</option>
            <option value="commission">Most commission</option>
            <option value="name">Name A–Z</option>
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
          <div role="group" aria-label="Cycle" className="inline-flex rounded-lg bg-gray-100 p-0.5 text-xs font-medium">
            {([["current", "This cycle, so far"], ["previous", "Last cycle, closed"]] as const).map(([k, l]) => (
              <button key={k} type="button" aria-pressed={period === k} onClick={() => setPeriod(k)} className={`rounded-md px-3 py-1 ${period === k ? "bg-white text-gray-900 shadow-sm" : "text-gray-500"}`}>{l}</button>
            ))}
          </div>
          {band && (
            <button type="button" onClick={() => setParams({})} className="text-xs font-medium text-[#1658E5] hover:underline">
              Showing riders who need coaching. Show everyone
            </button>
          )}
          <KpiLegend />
        </div>
      </Panel>

      <Panel bodyClassName="p-0">
        {shown.length === 0 ? (
          <Empty title="No riders match these filters" hint="Clear a filter or search for a different name." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs text-gray-500">
                <tr>
                  <th className="w-10 px-4 py-2.5 font-medium">#</th>
                  <th className="px-2 py-2.5 font-medium">Rider or driver</th>
                  <th className="w-[280px] px-2 py-2.5 font-medium">KPI tape</th>
                  <th className="px-2 py-2.5 font-medium">Score</th>
                  <th className="px-2 py-2.5 text-right font-medium">Commission</th>
                  <th className="px-2 py-2.5 font-medium">Bonus</th>
                  <th className="w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {shown.map((r, i) => {
                  const e = evals[r.id][period];
                  const failing = e.eligibility.checks.filter((c) => !c.pass);
                  const pol = policyFor(r, config.policies);
                  return (
                    <tr key={r.id} className="hover:bg-gray-50/70">
                      <td className="px-4 py-3 font-outfit tabular-nums text-gray-400">{(current - 1) * PAGE + i + 1}</td>
                      <td className="px-2 py-3">
                        <Link to={`${BASE}/riders/${r.id}`} className="flex items-center gap-3">
                          <Avatar name={r.name} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium text-gray-900 hover:text-[#1658E5]">{r.name}</span>
                            <span className="block text-xs text-gray-500">{CATEGORY_LABEL[r.category]} · {r.vehicleReg} · {r.location}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="px-2 py-3"><CommissionTape lines={e.lines} size="md" /></td>
                      <td className="px-2 py-3"><ScoreRing score={e.score} size={42} /></td>
                      <td className="px-2 py-3 text-right">
                        <span className="font-outfit font-semibold tabular-nums text-gray-900">{naira(e.pay.commission)}</span>
                        <span className="block text-[11px] text-gray-400">of {naira(pol.commissionPool)}</span>
                      </td>
                      <td className="px-2 py-3">
                        {e.eligibility.eligible ? (
                          <Pill tone="green">{period === "current" ? "On pace" : "Earned"}</Pill>
                        ) : (
                          <span title={failing.map((c) => `${c.label}: ${c.have}, needs ${c.need}`).join("\n")}>
                            <Pill tone="amber">{period === "current" ? "At risk" : "Not earned"}</Pill>
                            <span className="mt-0.5 block text-[11px] text-gray-500">{failing[0]?.label}</span>
                          </span>
                        )}
                      </td>
                      <td className="pr-3"><ChevronRight className="h-4 w-4 text-gray-300" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-gray-100 px-4 py-2.5 text-xs text-gray-500">
          <span>{rows.length} {rows.length === 1 ? "rider" : "riders"}{period === "current" ? ". Bonus targets are prorated by days worked so far." : ""}</span>
          {pages > 1 && (
            <span className="inline-flex items-center gap-2">
              <button type="button" aria-label="Previous page" disabled={current <= 1} onClick={() => setPage(current - 1)} className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
              Page {current} of {pages}
              <button type="button" aria-label="Next page" disabled={current >= pages} onClick={() => setPage(current + 1)} className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
            </span>
          )}
        </div>
      </Panel>
    </div>
  );
}
