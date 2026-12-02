import React, { useEffect, useMemo, useRef, useState } from "react";
import { Bell, Check, CopyX, MapPinOff, RotateCcw, ShieldCheck, Timer, Truck, UserCheck, X } from "lucide-react";
import { KPI_META, bonusEligibility, computeCommission, naira, percent } from "@/api/commission/calc";
import { CURRENT_CYCLE, PAYMENT_HISTORY, PREVIOUS_CYCLE, policyFor } from "@/api/commission/sampleData";
import type { KpiInputs } from "@/api/commission/types";
import { statementTotal, useCommission } from "./store";
import { CommissionTape, KpiGlyph, Panel, PayBar, PaymentPill, WhyBox, btnGhost, day, selectCls } from "./ui";

interface Notice { id: number; title: string; body: string; tone: "good" | "info" | "warn" }
interface LogLine { id: number; text: string; ignored?: boolean }

function useCountUp(target: number) {
  const [shown, setShown] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setShown(target); from.current = target; return; }
    const start = from.current;
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 700);
      setShown(Math.round(start + (target - start) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick); else from.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = target; };
  }, [target]);
  return shown;
}

export default function RiderApp() {
  const { riders, statements, config } = useCommission();
  const [riderId, setRiderId] = useState("rdr-02");
  const rider = riders.find((r) => r.id === riderId)!;
  const policy = policyFor(rider, config.policies);

  const [inputs, setInputs] = useState<KpiInputs>(rider.current);
  const [review, setReview] = useState(0); // km flagged and waiting for a supervisor
  const [notices, setNotices] = useState<Notice[]>([]);
  const [log, setLog] = useState<LogLine[]>([]);
  const seq = useRef(1);
  const lastEvent = useRef<{ id: string; apply: () => void } | null>(null);
  const seen = useRef(new Set<string>());

  useEffect(() => { setInputs(rider.current); setReview(0); setNotices([]); setLog([]); seen.current = new Set(); lastEvent.current = null; }, [rider]);

  const calc = (i: KpiInputs) => {
    const c = computeCommission(policy, i);
    const e = bonusEligibility({ ...policy.eligibility, minVerifiedTasks: Math.round((policy.eligibility.minVerifiedTasks * rider.workingDays) / 6), minWorkingDays: Math.min(policy.eligibility.minWorkingDays, rider.workingDays) }, { verifiedTasks: i.assignedVerified + i.additionalVerified, score: c.score, confirmedCritical: rider.confirmedCritical, workingDays: rider.workingDays });
    return { c, e };
  };
  const { c: result, e: elig } = useMemo(() => calc(inputs), [inputs, policy, rider]); // eslint-disable-line react-hooks/exhaustive-deps
  const base = policy.baseDaily * rider.workingDays;
  const bonus = elig.eligible ? policy.standardBonus : 0;
  const total = base + bonus + result.commission;
  const animated = useCountUp(total);

  const notify = (n: Omit<Notice, "id">) => setNotices((x) => [{ ...n, id: seq.current++ }, ...x].slice(0, 6));
  const record = (text: string, ignored = false) => setLog((x) => [{ id: seq.current++, text, ignored }, ...x].slice(0, 8));

  /** Applies one server event. Re-sending the same event id changes nothing. */
  const send = (label: string, make: (i: KpiInputs) => KpiInputs, after?: () => void) => {
    const id = `evt-${seq.current}`;
    const apply = () => {
      if (seen.current.has(id)) {
        record(`${label}: duplicate ignored, already credited`, true);
        notify({ tone: "info", title: "Nothing changed", body: "That update had already been counted, so you weren't paid twice." });
        return;
      }
      seen.current.add(id);
      const next = make(inputs);
      const before = calc(inputs);
      const afterCalc = calc(next);
      const delta = afterCalc.c.commission - before.c.commission;
      setInputs(next);
      after?.();
      record(`${label}${delta ? `: ${delta > 0 ? "+" : "−"}${naira(Math.abs(delta))}` : ""}`);
      if (delta > 0) notify({ tone: "good", title: label.startsWith("Additional") ? "Additional task commission credited" : "Task commission credited", body: `${naira(delta)} added to your earnings.` });
      if (delta < 0) notify({ tone: "warn", title: "Commission adjustment recorded", body: `${naira(Math.abs(delta))} was taken off after a supervisor's decision.` });
      const moved = afterCalc.c.lines.filter((l, n) => Math.round((l.rate ?? 0) * 100) !== Math.round((before.c.lines[n].rate ?? 0) * 100));
      if (moved.length) notify({ tone: "info", title: "Score updated", body: moved.map((l) => `${KPI_META[l.key].short} ${percent(before.c.lines[afterCalc.c.lines.indexOf(l)].rate)} → ${percent(l.rate)}`).join(" · ") });
      if (!before.e.eligible && afterCalc.e.eligible) notify({ tone: "good", title: "Standard bonus unlocked", body: `You've met every condition for the ${naira(policy.standardBonus)} bonus.` });
    };
    lastEvent.current = { id, apply };
    apply();
    seq.current += 1;
  };

  const doneAssigned = (i: KpiInputs, onTime: boolean, km = 5): KpiInputs => ({
    ...i,
    assignedEligible: i.assignedVerified < i.assignedEligible ? i.assignedEligible : i.assignedEligible + 1,
    assignedVerified: i.assignedVerified + 1,
    timedEligible: i.timedEligible + 1,
    onTime: i.onTime + (onTime ? 1 : 0),
    monitoredKm: i.monitoredKm + km,
    compliantKm: i.compliantKm + km,
  });

  const actions: Array<{ group: string; icon: React.ReactNode; label: string; hint: string; run: () => void; off?: boolean }> = [
    { group: "The rider", icon: <Check className="h-4 w-4" />, label: "Finishes an assigned task on time", hint: "Proof is verified", run: () => send("Assigned task finished on time", (i) => doneAssigned(i, true)) },
    { group: "The rider", icon: <Truck className="h-4 w-4" />, label: "Finishes an additional task", hint: "Extra work, same proof rules", run: () => send("Additional task finished", (i) => ({ ...i, additionalEligible: i.additionalVerified < i.additionalEligible ? i.additionalEligible : i.additionalEligible + 1, additionalVerified: i.additionalVerified + 1, timedEligible: i.timedEligible + 1, onTime: i.onTime + 1, monitoredKm: i.monitoredKm + 4, compliantKm: i.compliantKm + 4 })) },
    { group: "The rider", icon: <Timer className="h-4 w-4" />, label: "Finishes a task late", hint: "Done, but past the allowed time", run: () => send("Assigned task finished late", (i) => doneAssigned(i, false)) },
    { group: "The rider", icon: <MapPinOff className="h-4 w-4" />, label: "Leaves the route for 1.5 km", hint: "Flagged, not penalised yet", run: () => send("Left the route (1.5 km)", (i) => i, () => { setReview((r) => r + 1.5); notify({ tone: "warn", title: "Route violation detected", body: "1.5 km is under review. Your score is not reduced unless a supervisor confirms it." }); }) },
    { group: "The supervisor", icon: <ShieldCheck className="h-4 w-4" />, label: "Confirms the violation", hint: "Now it counts against the route score", off: review === 0, run: () => send("Violation confirmed", (i) => ({ ...i, monitoredKm: i.monitoredKm + review }), () => setReview(0)) },
    { group: "The supervisor", icon: <UserCheck className="h-4 w-4" />, label: "Approves it as an exception", hint: "A road was closed. No penalty", off: review === 0, run: () => send("Exception approved", (i) => ({ ...i, monitoredKm: i.monitoredKm + review, compliantKm: i.compliantKm + review }), () => { setReview(0); notify({ tone: "good", title: "Exception approved", body: "The detour won't count against you." }); }) },
  ];

  const pending = statements.find((s) => s.riderId === rider.id);
  const history = PAYMENT_HISTORY[rider.id] ?? [];
  const metChecks = elig.checks.filter((c) => c.pass).length;

  return (
    <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
      <div className="mx-auto w-full max-w-[380px]">
        <div className="rounded-[44px] bg-slate-900 p-3 shadow-2xl">
          <div className="relative h-[720px] overflow-hidden rounded-[34px] bg-slate-50" aria-label="Preview of the rider app">
            <div className="flex items-center justify-between bg-white px-6 pb-1 pt-3 text-[11px] font-semibold text-gray-900"><span>9:41</span><span className="h-5 w-20 rounded-full bg-slate-900" aria-hidden /><span>TraccBOX</span></div>
            <div className="h-[calc(100%-32px)] overflow-y-auto px-4 pb-6">
              <header className="flex items-end justify-between pb-3 pt-2">
                <div><p className="text-[11px] text-gray-500">Hello, {rider.name.split(" ")[0]}</p><h2 className="font-outfit text-xl font-semibold text-gray-900">My earnings</h2></div>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-800">Provisional</span>
              </header>

              <section className="rounded-2xl bg-[#1658E5] p-4 text-white" aria-live="polite">
                <p className="text-[11px] text-blue-100">Earned so far · {day(`${CURRENT_CYCLE.start}T00:00:00Z`)} – {day(`${CURRENT_CYCLE.end}T00:00:00Z`)}</p>
                <p className="mt-0.5 font-outfit text-4xl font-semibold tabular-nums" data-testid="phone-total">{naira(animated)}</p>
                <div className="mt-3 [&_li]:text-blue-50 [&_li_span]:text-white"><PayBar onDark base={base} bonus={bonus} commission={result.commission} /></div>
              </section>

              <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-gray-900">Standard bonus</h3><span className="font-outfit text-sm font-semibold tabular-nums">{naira(policy.standardBonus)}</span></div>
                <p className="mt-0.5 text-[11px] text-gray-500">{elig.eligible ? "You're on track to earn this." : `${metChecks} of ${elig.checks.length} conditions met so far.`}</p>
                <ul className="mt-2 space-y-1">
                  {elig.checks.map((c) => <li key={c.id} className="flex items-center gap-2 text-[11px] text-gray-700">{c.pass ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <X className="h-3.5 w-3.5 text-amber-600" />}{c.label}: {c.have} <span className="text-gray-400">(needs {c.need})</span></li>)}
                </ul>
              </section>

              <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm">
                <div className="flex items-center justify-between"><h3 className="text-sm font-semibold text-gray-900">Commission</h3><span className="font-outfit text-sm font-semibold tabular-nums">{naira(result.commission)} <span className="font-normal text-gray-400">of {naira(result.pool)}</span></span></div>
                <div className="mt-2"><CommissionTape lines={result.lines} size="lg" /></div>
                <ul className="mt-3 space-y-2">
                  {result.lines.map((l) => (
                    <li key={l.key} className="flex items-center gap-2 text-xs">
                      <KpiGlyph k={l.key} size={13} />
                      <span className="flex-1"><span className="font-medium text-gray-900">{KPI_META[l.key].short}</span><span className="block text-[10px] text-gray-500">{l.explain}</span></span>
                      <span className="text-right"><span className="block font-outfit font-semibold tabular-nums">{l.rate === null ? "n/a" : percent(l.rate)}</span><span className="block text-[10px] tabular-nums text-gray-500">{naira(l.earned)}</span></span>
                    </li>
                  ))}
                </ul>
              </section>

              {pending && (
                <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm">
                  <h3 className="text-sm font-semibold text-gray-900">Pending payment</h3>
                  <div className="mt-1 flex items-center justify-between"><span className="font-outfit text-lg font-semibold tabular-nums">{naira(statementTotal(pending))}</span><PaymentPill status={pending.status} /></div>
                  <p className="text-[11px] text-gray-500">{PREVIOUS_CYCLE.label} · {pending.reference}</p>
                </section>
              )}

              <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm" aria-live="polite">
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-gray-900"><Bell className="h-3.5 w-3.5" />Alerts</h3>
                {notices.length === 0 ? <p className="mt-1 text-[11px] text-gray-500">Updates appear here as they happen.</p> : (
                  <ul className="mt-2 space-y-2">
                    {notices.map((n) => (
                      <li key={n.id} className={`rounded-lg border-l-4 px-2.5 py-1.5 ${n.tone === "good" ? "border-emerald-500 bg-emerald-50" : n.tone === "warn" ? "border-amber-500 bg-amber-50" : "border-blue-400 bg-blue-50"}`}>
                        <p className="text-[11px] font-semibold text-gray-900">{n.title}</p><p className="text-[11px] text-gray-600">{n.body}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="mt-3 rounded-2xl bg-white p-3.5 shadow-sm">
                <h3 className="text-sm font-semibold text-gray-900">Payment history</h3>
                <ul className="mt-1 divide-y divide-gray-100">
                  {history.map((h) => <li key={h.reference} className="flex items-center justify-between py-1.5 text-[11px]"><span className="text-gray-600">{day(`${h.periodStart}T00:00:00Z`)} – {day(`${h.periodEnd}T00:00:00Z`)}</span><span className="font-medium tabular-nums text-gray-900">{naira(h.total)}</span></li>)}
                </ul>
              </section>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-5">
        <Panel title="Make something happen" subtitle="Each button stands for a message from the server. The phone updates by itself, with no refresh.">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <label htmlFor="sim-rider" className="text-xs font-medium text-gray-700">Rider shown on the phone</label>
            <select id="sim-rider" value={riderId} onChange={(e) => setRiderId(e.target.value)} className={selectCls}>
              {riders.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
            <button type="button" className={btnGhost} onClick={() => { setInputs(rider.current); setReview(0); setNotices([]); setLog([]); seen.current = new Set(); }}><RotateCcw className="h-3.5 w-3.5" />Start over</button>
          </div>
          {["The rider", "The supervisor"].map((g) => (
            <div key={g} className="mb-4 last:mb-0">
              <h3 className="mb-2 text-xs font-semibold text-gray-500">{g === "The rider" ? "What the rider does" : "What a supervisor decides"}</h3>
              <div className="grid gap-2 sm:grid-cols-2">
                {actions.filter((a) => a.group === g).map((a) => (
                  <button key={a.label} type="button" disabled={a.off} onClick={a.run} className="flex items-start gap-3 rounded-xl border border-gray-200 bg-white p-3 text-left hover:border-[#1658E5] hover:bg-blue-50/40 disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:border-gray-200 disabled:hover:bg-white">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-700">{a.icon}</span>
                    <span><span className="block text-sm font-medium text-gray-900">{a.label}</span><span className="block text-xs text-gray-500">{a.off ? "Needs a flagged route violation first" : a.hint}</span></span>
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="mt-4 border-t border-gray-100 pt-4">
            <button type="button" className={btnGhost} disabled={!lastEvent.current} onClick={() => lastEvent.current?.apply()}><CopyX className="h-4 w-4" />Send the last update again</button>
            <p className="mt-1.5 text-xs text-gray-500">Networks repeat messages. A repeated update never pays twice.</p>
          </div>
        </Panel>

        <Panel title="What just happened" bodyClassName="p-0">
          {log.length === 0 ? <p className="p-4 text-sm text-gray-500">Press a button above. The change and the new amount appear here and on the phone.</p> : (
            <ol className="divide-y divide-gray-100">{log.map((l) => <li key={l.id} className={`px-4 py-2 text-sm ${l.ignored ? "text-gray-400" : "text-gray-800"}`}>{l.text}</li>)}</ol>
          )}
        </Panel>
        {review > 0 && <WhyBox><b>{review} km is waiting for a supervisor.</b> It isn't counted for or against the rider until someone decides.</WhyBox>}
      </div>
    </div>
  );
}
