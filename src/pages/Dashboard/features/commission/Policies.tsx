import React, { useMemo, useState } from "react";
import { AlertTriangle, Check, RotateCcw } from "lucide-react";
import { KPI_META, computeCommission, bonusEligibility, naira, rebalanceWeights, weightsTotal } from "@/api/commission/calc";
import { KPI_KEYS, type CommissionConfig, type EvidenceType, type KpiInputs, type KpiKey, type NaRule, type PayCycle, type PayPolicy } from "@/api/commission/types";
import { useCommission } from "./store";
import { CommissionTape, KpiGlyph, Money, Panel, Range, VIOLATION_LABEL, VIOLATION_SYSTEM_ACTION, WhyBox, btnGhost, btnPrimary, inputCls, selectCls } from "./ui";

const NA_OPTIONS: Array<{ v: NaRule; label: string; hint: string }> = [
  { v: "redistribute", label: "Share its weight with the other KPIs", hint: "Recommended. If a rider was offered no additional tasks, those 30 points are spread across the other three, so nobody is paid less for work that didn't exist." },
  { v: "full", label: "Pay it in full", hint: "The rider gets that KPI's whole share. Generous, and it can be gamed by avoiding extra work." },
  { v: "zero", label: "Pay nothing for it", hint: "Strict. Riders lose that share when no work was offered, which may feel unfair." },
];
const EVIDENCE: Array<[EvidenceType, string]> = [["otp", "OTP code"], ["photo", "Photo"], ["signature", "Signature"], ["qr", "QR scan"]];
const CAT: Record<string, string> = { motorcycle: "Motorcycle rider", van: "Delivery van driver", truck: "Truck driver" };

const NumberField: React.FC<{ id: string; label: string; value: number; onChange: (n: number) => void; suffix?: string; prefix?: string; min?: number; help?: string }> = ({ id, label, value, onChange, suffix, prefix, min = 0, help }) => (
  <div>
    <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-700">{label}</label>
    <div className="flex items-center gap-1.5">
      {prefix && <span className="text-sm text-gray-500">{prefix}</span>}
      <input id={id} type="number" min={min} value={Number.isNaN(value) ? "" : value} onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))} className={inputCls} />
      {suffix && <span className="whitespace-nowrap text-xs text-gray-500">{suffix}</span>}
    </div>
    {help && <p className="mt-1 text-[11px] text-gray-400">{help}</p>}
  </div>
);

function describe(before: CommissionConfig, after: CommissionConfig): string[] {
  const out: string[] = [];
  after.policies.forEach((p, i) => {
    const b = before.policies[i];
    const chk = (label: string, x: string | number, y: string | number) => x !== y && out.push(`${p.name}: ${label} ${x} → ${y}`);
    chk("base per day", naira(b.baseDaily), naira(p.baseDaily));
    chk("standard bonus", naira(b.standardBonus), naira(p.standardBonus));
    chk("commission pool", naira(b.commissionPool), naira(p.commissionPool));
    KPI_KEYS.forEach((k) => chk(`${KPI_META[k].short} weight`, `${b.weights[k]}%`, `${p.weights[k]}%`));
    chk("no-data rule", b.naRule, p.naRule);
    (Object.keys(p.eligibility) as Array<keyof PayPolicy["eligibility"]>).forEach((k) => chk(`eligibility ${k}`, b.eligibility[k], p.eligibility[k]));
    chk("proof required", b.evidence.join("+") || "none", p.evidence.join("+") || "none");
  });
  (Object.keys(after.route) as Array<keyof typeof after.route>).forEach((k) => after.route[k] !== before.route[k] && out.push(`Route rule ${k}: ${before.route[k]} → ${after.route[k]}`));
  (Object.keys(after.approval) as Array<keyof typeof after.approval>).forEach((k) => after.approval[k] !== before.approval[k] && out.push(`Approval ${k}: ${before.approval[k]} → ${after.approval[k]}`));
  return out;
}

export default function Policies() {
  const { config, saveConfig } = useCommission();
  const [draft, setDraft] = useState<CommissionConfig>(config);
  const [idx, setIdx] = useState(0);
  const [reason, setReason] = useState("");
  const [saved, setSaved] = useState(false);
  const [sim, setSim] = useState<Record<KpiKey, number>>({ assigned: 80, additional: 60, route: 95, time: 90 });
  const [noExtra, setNoExtra] = useState(false);

  const p = draft.policies[idx];
  const changes = useMemo(() => describe(config, draft), [config, draft]);
  const total = weightsTotal(p.weights);
  const invalid = draft.policies.some((x) => weightsTotal(x.weights) !== 100) || draft.policies.some((x) => [x.baseDaily, x.standardBonus, x.commissionPool].some((n) => Number.isNaN(n) || n < 0));
  const dirty = changes.length > 0;

  const patch = (fn: (x: PayPolicy) => PayPolicy) => { setSaved(false); setDraft((d) => ({ ...d, policies: d.policies.map((x, i) => (i === idx ? fn(x) : x)) })); };
  const setWeight = (k: KpiKey, n: number) => patch((x) => ({ ...x, weights: { ...x.weights, [k]: Number.isNaN(n) ? 0 : Math.max(0, Math.min(100, n)) } }));

  const inputs: KpiInputs = { assignedEligible: 100, assignedVerified: sim.assigned, additionalEligible: noExtra ? 0 : 100, additionalVerified: noExtra ? 0 : sim.additional, monitoredKm: 100, compliantKm: sim.route, timedEligible: 100, onTime: sim.time };
  const result = computeCommission(p, inputs);
  const elig = bonusEligibility(p.eligibility, { verifiedTasks: p.eligibility.minVerifiedTasks, score: result.score, confirmedCritical: 0, workingDays: p.eligibility.minWorkingDays });
  const trial = result.commission + (elig.eligible ? p.standardBonus : 0);

  const save = () => {
    saveConfig(draft, { entity: dirty ? changes[0].split(":")[0] : "Policy", before: changes.map((c) => c.split(" → ")[0]).join("; "), after: changes.map((c) => c.split(" → ")[1] ?? "").join("; "), reason: `${reason.trim()}` });
    setReason(""); setSaved(true);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_340px]">
      <div className="space-y-5">
        <div role="tablist" aria-label="Pay policy" className="flex flex-wrap gap-1.5">
          {draft.policies.map((x, i) => (
            <button key={x.id} role="tab" type="button" aria-selected={i === idx} onClick={() => setIdx(i)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${i === idx ? "bg-gray-900 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50"}`}>{CAT[x.category]}</button>
          ))}
        </div>

        <Panel title="What riders can earn" subtitle={`Applies to every ${CAT[p.category].toLowerCase()}. Base pay stays separate from the bonus and commission.`}>
          <div className="grid gap-4 sm:grid-cols-3">
            <NumberField id="base" label="Base payment per working day" prefix="₦" value={p.baseDaily} onChange={(n) => patch((x) => ({ ...x, baseDaily: n }))} help="The agreed daily wage." />
            <NumberField id="bonus" label="Standard bonus per cycle" prefix="₦" value={p.standardBonus} onChange={(n) => patch((x) => ({ ...x, standardBonus: n }))} help="Paid only if every condition below is met." />
            <NumberField id="pool" label="Commission pool per cycle" prefix="₦" value={p.commissionPool} onChange={(n) => patch((x) => ({ ...x, commissionPool: n }))} help="The most commission one rider can earn." />
          </div>
        </Panel>

        <Panel title="How the commission pool is split" subtitle="Four KPIs decide it. The weights must add up to 100%."
          actions={<button type="button" className={btnGhost} onClick={() => patch((x) => ({ ...x, weights: rebalanceWeights(x.weights) }))}><RotateCcw className="h-3.5 w-3.5" />Make it 100%</button>}>
          <ul className="space-y-4">
            {KPI_KEYS.map((k) => (
              <li key={k} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[190px_1fr_70px_110px]">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-gray-900"><KpiGlyph k={k} />{KPI_META[k].label}</span>
                <Range value={p.weights[k]} label={`${KPI_META[k].short} weight`} onChange={(n) => setWeight(k, n)} color={KPI_META[k].color} />
                <span className="flex items-center gap-1"><input type="number" aria-label={`${KPI_META[k].short} weight, percent`} min={0} max={100} value={p.weights[k]} onChange={(e) => setWeight(k, Number(e.target.value))} className={`${inputCls} h-8 w-16 px-2 text-right`} /><span className="text-xs text-gray-500">%</span></span>
                <span className="text-right text-xs text-gray-500">up to <Money value={Math.round((p.commissionPool * p.weights[k]) / 100)} className="font-semibold text-gray-800" /></span>
              </li>
            ))}
          </ul>
          <div className={`mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm ${total === 100 ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`} role="status">
            {total === 100 ? <Check className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
            {total === 100 ? "The weights add up to 100%." : `The weights add up to ${total}%. They must add up to 100% before you can save.`}
          </div>
        </Panel>

        <Panel title="When a KPI has nothing to measure" subtitle="Example: a rider was offered no additional tasks this cycle.">
          <fieldset className="space-y-2">
            <legend className="sr-only">Rule when a KPI has no data</legend>
            {NA_OPTIONS.map((o) => (
              <label key={o.v} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${p.naRule === o.v ? "border-[#1658E5] bg-blue-50/50" : "border-gray-200 hover:bg-gray-50"}`}>
                <input type="radio" name="na" className="mt-1" checked={p.naRule === o.v} onChange={() => patch((x) => ({ ...x, naRule: o.v }))} />
                <span><span className="block text-sm font-medium text-gray-900">{o.label}</span><span className="block text-xs text-gray-500">{o.hint}</span></span>
              </label>
            ))}
          </fieldset>
        </Panel>

        <Panel title="Conditions for the standard bonus" subtitle="A rider gets the bonus only when every condition is met.">
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField id="e1" label="Verified tasks in the cycle, at least" value={p.eligibility.minVerifiedTasks} onChange={(n) => patch((x) => ({ ...x, eligibility: { ...x.eligibility, minVerifiedTasks: n } }))} />
            <NumberField id="e2" label="Performance score, at least" suffix="out of 100" value={p.eligibility.minKpiScore} onChange={(n) => patch((x) => ({ ...x, eligibility: { ...x.eligibility, minKpiScore: n } }))} />
            <NumberField id="e3" label="Confirmed critical violations, at most" value={p.eligibility.maxConfirmedCriticalViolations} onChange={(n) => patch((x) => ({ ...x, eligibility: { ...x.eligibility, maxConfirmedCriticalViolations: n } }))} help="Only confirmed cases count, never open ones." />
            <NumberField id="e4" label="Working days, at least" value={p.eligibility.minWorkingDays} onChange={(n) => patch((x) => ({ ...x, eligibility: { ...x.eligibility, minWorkingDays: n } }))} />
          </div>
          <fieldset className="mt-5">
            <legend className="mb-2 text-xs font-medium text-gray-700">Proof required before a task counts</legend>
            <div className="flex flex-wrap gap-2">
              {EVIDENCE.map(([v, l]) => (
                <label key={v} className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-sm ${p.evidence.includes(v) ? "border-[#1658E5] bg-blue-50 text-[#1658E5]" : "border-gray-200 text-gray-600"}`}>
                  <input type="checkbox" checked={p.evidence.includes(v)} onChange={(e) => patch((x) => ({ ...x, evidence: e.target.checked ? [...x.evidence, v] : x.evidence.filter((y) => y !== v) }))} />{l}
                </label>
              ))}
            </div>
            {p.evidence.length === 0 && <p className="mt-2 text-xs text-amber-700">With no proof required, any task a rider marks done could earn commission. We recommend at least one.</p>}
          </fieldset>
        </Panel>

        <Panel title="Route and GPS rules" subtitle="Used for every vehicle. Change them when roads or phones make alerts too noisy.">
          <div className="grid gap-4 sm:grid-cols-3">
            {([
              ["corridorMeters", "Allowed distance from the route", "metres", "Wider on roads with service lanes."],
              ["sustainedDeviationSeconds", "Off route for at least", "seconds", "Brief detours are ignored."],
              ["maxStopMinutes", "Longest unplanned stop", "minutes", ""],
              ["gpsIntervalSeconds", "GPS update every", "seconds", "Shorter drains the battery faster."],
              ["minAccuracyMeters", "Ignore GPS less accurate than", "metres", "Poor fixes are never penalised."],
            ] as const).map(([k, l, s, h]) => (
              <NumberField key={k} id={k} label={l} suffix={s} help={h || undefined} value={draft.route[k]} onChange={(n) => { setSaved(false); setDraft((d) => ({ ...d, route: { ...d.route, [k]: n } })); }} />
            ))}
          </div>
          <table className="mt-5 w-full text-left text-xs">
            <thead className="text-gray-500"><tr><th className="pb-1.5 font-medium">When the system sees</th><th className="pb-1.5 font-medium">It will</th></tr></thead>
            <tbody className="divide-y divide-gray-50">{(Object.keys(VIOLATION_LABEL) as Array<keyof typeof VIOLATION_LABEL>).map((k) => <tr key={k}><td className="py-1.5 text-gray-800">{VIOLATION_LABEL[k]}</td><td className="py-1.5 text-gray-600">{VIOLATION_SYSTEM_ACTION[k]}</td></tr>)}</tbody>
          </table>
        </Panel>

        <Panel title="Pay cycle and approval">
          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="cycle" className="mb-1 block text-xs font-medium text-gray-700">Pay cycle</label>
              <select id="cycle" className={`${selectCls} w-full`} value={draft.approval.cycle} onChange={(e) => { setSaved(false); setDraft((d) => ({ ...d, approval: { ...d.approval, cycle: e.target.value as PayCycle } })); }}>
                <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
              </select>
            </div>
            <NumberField id="second" label="Second approver needed above" prefix="₦" value={draft.approval.secondApprovalAbove} onChange={(n) => { setSaved(false); setDraft((d) => ({ ...d, approval: { ...d.approval, secondApprovalAbove: n } })); }} help="Enforced by the server." />
            <label className="flex cursor-pointer items-start gap-2 self-end rounded-lg border border-gray-200 p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={draft.approval.supervisorReviews} onChange={(e) => { setSaved(false); setDraft((d) => ({ ...d, approval: { ...d.approval, supervisorReviews: e.target.checked } })); }} />
              <span><span className="block font-medium text-gray-900">Supervisor verifies first</span><span className="block text-xs text-gray-500">Statements wait for a supervisor before finance sees them.</span></span>
            </label>
          </div>
          <div className="mt-4"><WhyBox>Supervisors can review performance but can't change approved amounts. Finance approves, and nobody can approve a statement they adjusted. Access is set under Roles and Permissions: <b>View commission</b> and <b>Approve commission</b>.</WhyBox></div>
        </Panel>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-4 xl:self-start">
        <Panel title="Try a rider" subtitle="See what this policy would pay. Nothing here changes a real rider.">
          <ul className="space-y-3">
            {KPI_KEYS.map((k) => (
              <li key={k}>
                <div className="flex items-center justify-between text-xs"><span className="inline-flex items-center gap-1.5 font-medium text-gray-800"><KpiGlyph k={k} size={12} />{KPI_META[k].short}</span><span className="tabular-nums text-gray-500">{k === "additional" && noExtra ? "no tasks offered" : `${sim[k]}%`}</span></div>
                <div className="mt-2"><Range value={sim[k]} disabled={k === "additional" && noExtra} label={`${KPI_META[k].short} achievement`} onChange={(n) => setSim((s) => ({ ...s, [k]: n }))} color={KPI_META[k].color} /></div>
              </li>
            ))}
          </ul>
          <label className="mt-2 flex cursor-pointer items-center gap-2 text-xs text-gray-600"><input type="checkbox" checked={noExtra} onChange={(e) => setNoExtra(e.target.checked)} />No additional tasks were offered</label>
          <div className="mt-4"><CommissionTape lines={result.lines} size="lg" /></div>
          <dl className="mt-4 space-y-1.5 text-sm">
            {result.lines.map((l) => (
              <div key={l.key} className="flex justify-between text-xs"><dt className="text-gray-500">{KPI_META[l.key].short}</dt><dd className="tabular-nums text-gray-800">{l.rate === null && p.naRule === "redistribute" ? "shared" : naira(l.earned)}</dd></div>
            ))}
            <div className="flex justify-between border-t border-gray-100 pt-2"><dt className="font-medium text-gray-900">Commission</dt><dd><Money value={result.commission} className="font-semibold" /></dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Standard bonus</dt><dd><Money value={elig.eligible ? p.standardBonus : 0} /></dd></div>
            <div className="flex justify-between"><dt className="text-gray-600">Score</dt><dd className="tabular-nums">{result.score.toFixed(0)} of 100</dd></div>
          </dl>
          <div className="mt-3 flex items-end justify-between rounded-xl bg-gray-900 px-4 py-3 text-white"><span className="text-xs">Commission and bonus</span><Money value={trial} className="text-2xl font-semibold" /></div>
          <p className="mt-2 text-[11px] text-gray-400">{elig.eligible ? "The bonus is included: this score meets the minimum." : `No bonus: a score of ${result.score.toFixed(0)} is under the minimum of ${p.eligibility.minKpiScore}.`} Excludes base pay of {naira(p.baseDaily)} a day.</p>
        </Panel>
        {saved && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Saved in this preview and added to the audit log. Riders aren't affected until the backend is connected.</p>}
      </aside>

      {dirty && (
        <div className="fixed inset-x-0 bottom-0 z-40 !m-0 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-4px_16px_rgba(0,0,0,.08)] backdrop-blur md:left-64" role="region" aria-label="Unsaved changes">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
            <div className="min-w-[200px] text-sm"><b className="text-gray-900">{changes.length} unsaved {changes.length === 1 ? "change" : "changes"}</b><span className="block max-w-md truncate text-xs text-gray-500">{changes[0]}{changes.length > 1 ? ` and ${changes.length - 1} more` : ""}</span></div>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you changing this? (required)" aria-label="Reason for the change" className={`${inputCls} min-w-[240px] flex-1`} />
            <button type="button" className={btnGhost} onClick={() => { setDraft(config); setReason(""); }}>Discard</button>
            <button type="button" className={btnPrimary} disabled={invalid || !reason.trim()} onClick={save}>Save changes</button>
          </div>
          {invalid && <p className="mx-auto mt-1 max-w-5xl text-xs text-red-600">Fix the highlighted problems first: each policy's weights must total 100% and amounts can't be blank.</p>}
        </div>
      )}
      
    </div>
  );
}
