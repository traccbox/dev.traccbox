import React, { useMemo } from "react";
import { Link } from "react-router-dom";
import { AlertOctagon, ArrowRight, Banknote, Gauge, Route, UserX, XCircle } from "lucide-react";
import { KPI_META, naira, percent } from "@/api/commission/calc";
import { PREVIOUS_CYCLE, policyFor } from "@/api/commission/sampleData";
import { KPI_KEYS, type PaymentStatus } from "@/api/commission/types";
import { statementTotal, useCommission } from "./store";
import {
  Avatar, BASE, CASE_META, CommissionTape, KpiGlyph, Money, PAYMENT_META, PayBar, Panel, ScoreRing, Stat, scoreBand,
} from "./ui";

const STAGES: PaymentStatus[] = ["accumulating", "awaiting_verification", "pending_approval", "approved", "processing", "paid"];

export default function Overview() {
  const { riders, evals, statements, violations, config } = useCommission();

  const d = useMemo(() => {
    const sum = (f: (id: string) => number) => riders.reduce((s, r) => s + f(r.id), 0);
    const inputs = riders.map((r) => r.current);
    const total = (k: keyof (typeof inputs)[0]) => inputs.reduce((s, i) => s + i[k], 0);
    const stage = (st: PaymentStatus) => {
      if (st === "accumulating") return { count: riders.length, amount: sum((id) => evals[id].current.pay.total) };
      const list = statements.filter((s) => s.status === st);
      return { count: list.length, amount: list.reduce((s, x) => s + statementTotal(x), 0) };
    };
    const lines = KPI_KEYS.map((k) => {
      const earned = sum((id) => evals[id].current.lines.find((l) => l.key === k)!.earned);
      const max = sum((id) => evals[id].current.lines.find((l) => l.key === k)!.max);
      return { k, earned, max };
    });
    return {
      stages: STAGES.map((st) => ({ st, ...stage(st) })),
      verified: total("assignedVerified") + total("additionalVerified"),
      eligible: total("assignedEligible") + total("additionalEligible"),
      routeRate: total("compliantKm") / (total("monitoredKm") || 1),
      timeRate: total("onTime") / (total("timedEligible") || 1),
      commission: sum((id) => evals[id].current.pay.commission),
      bonusLiability: sum((id) => evals[id].current.pay.bonus),
      bonusPotential: riders.reduce((s, r) => s + policyFor(r, config.policies).standardBonus, 0),
      base: sum((id) => evals[id].current.pay.base),
      lines,
    };
  }, [riders, evals, statements, config.policies]);

  const open = violations.filter((v) => CASE_META[v.status].open);
  const critical = open.filter((v) => v.severity === "critical");
  const toApprove = statements.filter((s) => s.status === "pending_approval");
  const failed = statements.filter((s) => s.status === "failed");
  const ranked = [...riders].sort((a, b) => evals[b.id].current.score - evals[a.id].current.score);
  const coaching = ranked.filter((r) => scoreBand(evals[r.id].current.score).label === "Needs coaching");
  const queue = d.stages.filter((s) => ["awaiting_verification", "pending_approval", "approved"].includes(s.st)).sort((a, b) => b.amount - a.amount)[0];
  const maxStage = Math.max(...d.stages.map((s) => s.amount), 1);

  const attention = [
    { show: critical.length > 0, icon: <AlertOctagon className="h-4 w-4" />, tone: "text-red-600 bg-red-50", title: `${critical.length} critical route ${critical.length === 1 ? "violation needs" : "violations need"} a decision`, hint: "Pay is not affected until a case is confirmed.", to: `${BASE}/violations` },
    { show: toApprove.length > 0, icon: <Banknote className="h-4 w-4" />, tone: "text-blue-700 bg-blue-50", title: `${toApprove.length} statements are waiting for approval`, hint: `${naira(toApprove.reduce((s, x) => s + statementTotal(x), 0))} for ${PREVIOUS_CYCLE.label}.`, to: `${BASE}/payments?status=pending_approval` },
    { show: failed.length > 0, icon: <XCircle className="h-4 w-4" />, tone: "text-red-600 bg-red-50", title: `${failed.length} payment failed at the bank`, hint: "Fix the account details, then retry.", to: `${BASE}/payments?status=failed` },
    { show: coaching.length > 0, icon: <UserX className="h-4 w-4" />, tone: "text-amber-700 bg-amber-50", title: `${coaching.length} riders are scoring below 65`, hint: "Their bonus is at risk. See what is dragging the score down.", to: `${BASE}/riders?band=coaching` },
  ].filter((a) => a.show);

  return (
    <div className="space-y-5">
      <Panel
        title="Where the money is"
        subtitle="Every rider's pay moves left to right. The running cycle is provisional until it closes on 6 Dec."
        bodyClassName="p-4 pt-5"
      >
        <ol className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-6">
          {d.stages.map(({ st, count, amount }, i) => {
            const meta = PAYMENT_META[st];
            const stuck = queue?.st === st;
            return (
              <li key={st} className="relative">
                <Link to={st === "accumulating" ? `${BASE}/riders` : `${BASE}/payments?status=${st}`} className="group block rounded-xl p-1 -m-1 hover:bg-gray-50">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
                    <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[9px] font-bold ${st === "paid" ? "bg-emerald-100 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>{i + 1}</span>
                    {meta.label}
                  </div>
                  <div className="mt-1 font-outfit text-xl font-semibold tabular-nums text-gray-900">{naira(amount)}</div>
                  <div className="text-[11px] text-gray-400">{count} {st === "accumulating" ? "riders" : "statements"}</div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
                    <div className={`h-full rounded-full ${st === "paid" ? "bg-emerald-500" : stuck ? "bg-amber-500" : "bg-[#1658E5]"}`} style={{ width: `${Math.max(3, (amount / maxStage) * 100)}%` }} />
                  </div>
                  {stuck && <div className="mt-1 text-[10px] font-medium text-amber-700">Biggest queue</div>}
                </Link>
              </li>
            );
          })}
        </ol>
        {(failed.length > 0 || statements.some((s) => s.status === "reversed")) && (
          <p className="mt-4 border-t border-gray-100 pt-3 text-xs text-gray-500">
            Outside the flow: {statements.filter((s) => s.status === "failed").length} failed and {statements.filter((s) => s.status === "reversed").length} reversed.
          </p>
        )}
      </Panel>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Riders and drivers" value={riders.length} hint={`${riders.filter((r) => r.category === "motorcycle").length} motorcycle · ${riders.filter((r) => r.category === "van").length} van · ${riders.filter((r) => r.category === "truck").length} truck`} to={`${BASE}/riders`} />
        <Stat label="Tasks verified" value={`${d.verified}/${d.eligible}`} hint={`${percent(d.verified / (d.eligible || 1))} of eligible tasks, this cycle so far`} />
        <Stat label="Average on-route" value={percent(d.routeRate, 1)} hint="Distance within the approved corridor" />
        <Stat label="Open route violations" value={open.length} hint={`${critical.length} critical`} tone={critical.length ? "bad" : "default"} to={`${BASE}/violations`} />
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <Panel title="Needs your attention" className="lg:col-span-3" bodyClassName="p-0">
          {attention.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">Nothing needs a decision right now.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {attention.map((a) => (
                <li key={a.title}>
                  <Link to={a.to} className="flex items-center gap-3 px-4 py-3 hover:bg-gray-50">
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${a.tone}`}>{a.icon}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-gray-900">{a.title}</span>
                      <span className="block text-xs text-gray-500">{a.hint}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 text-gray-300" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel title="What this cycle is costing" subtitle="Provisional, if the cycle closed now" className="lg:col-span-2">
          <PayBar base={d.base} bonus={d.bonusLiability} commission={d.commission} pendingBonus={d.bonusPotential - d.bonusLiability} />
          <div className="mt-4 flex items-end justify-between border-t border-gray-100 pt-3">
            <span className="text-xs text-gray-500">Total payable</span>
            <Money value={d.base + d.bonusLiability + d.commission} className="text-2xl font-semibold text-gray-900" />
          </div>
        </Panel>
      </div>

      <Panel title="How the team is doing on each KPI" subtitle="The share of each commission pool earned so far this cycle">
        <ul className="grid gap-4 md:grid-cols-2">
          {d.lines.map(({ k, earned, max }) => {
            const rate = max ? earned / max : 0;
            return (
              <li key={k}>
                <div className="flex items-center gap-2 text-sm">
                  <KpiGlyph k={k} />
                  <span className="font-medium text-gray-900">{KPI_META[k].label}</span>
                  <span className="rounded bg-gray-100 px-1.5 text-[10px] font-medium text-gray-600">{config.policies[0].weights[k]}% of pool</span>
                  <span className="ml-auto font-outfit font-semibold tabular-nums">{percent(rate)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded bg-gray-100">
                  <div className="h-full rounded" style={{ width: `${rate * 100}%`, background: KPI_META[k].color }} />
                </div>
                <div className="mt-1 text-[11px] text-gray-500">{naira(earned)} earned of {naira(max)} available</div>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="grid gap-5 md:grid-cols-2">
        {[
          { title: "Leading this cycle", list: ranked.slice(0, 4), icon: <Gauge className="h-4 w-4 text-emerald-600" /> },
          { title: "Most likely to miss their bonus", list: [...ranked].reverse().slice(0, 4), icon: <Route className="h-4 w-4 text-amber-600" /> },
        ].map((g) => (
          <Panel key={g.title} title={<span className="inline-flex items-center gap-1.5">{g.icon}{g.title}</span>} bodyClassName="p-0">
            <ul className="divide-y divide-gray-100">
              {g.list.map((r) => (
                <li key={r.id}>
                  <Link to={`${BASE}/riders/${r.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-gray-50">
                    <Avatar name={r.name} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{r.name}</span>
                      <span className="mt-1 block max-w-[220px]"><CommissionTape lines={evals[r.id].current.lines} size="sm" /></span>
                    </span>
                    <ScoreRing score={evals[r.id].current.score} size={40} />
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        ))}
      </div>
    </div>
  );
}
