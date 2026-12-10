import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { KPI_META, bonusEligibility, computeCommission, naira, planMax } from "@/api/commission/calc";
import { KPI_KEYS, type CommissionConfig, type EvidenceType, type KpiAmounts, type KpiInputs, type KpiKey, type NaRule, type PayPolicy } from "@/api/commission/types";
import { useCommission } from "./store";
import { KpiGlyph, Money, Panel, btnGhost, btnPrimary, inputCls } from "./ui";

const WHAT: Record<KpiKey, string> = {
  assigned: "For each task the company gave them, in proportion to how many they finish and prove.",
  additional: "For extra tasks they pick up on top of their own, in proportion to how many they finish.",
  route: "For the share of their distance driven on the planned route.",
  time: "For the share of tasks finished within the expected time.",
};

const NA_OPTIONS: Array<{ v: NaRule; label: string; hint: string }> = [
  { v: "skip", label: "Leave it out that week", hint: "If there was nothing to count, that line is not on offer and nobody loses out." },
  { v: "full", label: "Pay it in full", hint: "Nothing to count is treated as a perfect result." },
  { v: "zero", label: "Pay nothing for it", hint: "Nothing to count is treated as a zero result." },
];

const PROOFS: Array<[EvidenceType, string]> = [["otp", "OTP from the customer"], ["photo", "Photo"], ["signature", "Signature"], ["qr", "QR scan"]];

/** A typical good week, so people can see what a plan pays before saving it. */
const TYPICAL: KpiInputs = { assignedEligible: 20, assignedVerified: 17, additionalEligible: 6, additionalVerified: 4, monitoredKm: 80, compliantKm: 72, timedEligible: 21, onTime: 18 };

const money = (v: string) => (v === "" ? 0 : Math.max(0, Math.round(Number(v)) || 0));

const NumberBox: React.FC<{ id: string; label: string; value: number; onChange: (n: number) => void; prefix?: string; suffix?: string; hint?: string }> = ({ id, label, value, onChange, prefix, suffix, hint }) => (
  <div>
    <label htmlFor={id} className="mb-1 block text-xs font-medium text-gray-700">{label}</label>
    <div className="flex items-center gap-1.5">
      {prefix && <span className="text-sm text-gray-500">{prefix}</span>}
      <input id={id} inputMode="numeric" className={`${inputCls} tabular-nums`} value={value === 0 ? "0" : String(value)} onChange={(e) => onChange(money(e.target.value.replace(/\D/g, "")))} />
      {suffix && <span className="whitespace-nowrap text-xs text-gray-500">{suffix}</span>}
    </div>
    {hint && <p className="mt-1 text-[11px] text-gray-400">{hint}</p>}
  </div>
);

const newPlan = (n: number): PayPolicy => ({
  id: `pol-new-${Date.now().toString(36)}`,
  name: `New pay plan ${n}`,
  baseDaily: 2500,
  standardBonus: 5000,
  amounts: { assigned: 4000, additional: 3000, route: 2000, time: 1000 },
  naRule: "skip",
  eligibility: { minVerifiedTasks: 20, minKpiScore: 60, maxConfirmedCriticalViolations: 0, minWorkingDays: 4 },
  evidence: ["otp", "photo"],
});

export default function PayPlans() {
  const { config, riders, saveConfig } = useCommission();
  const [draft, setDraft] = useState<CommissionConfig>(config);
  const [id, setId] = useState(config.policies[0]?.id ?? "");
  const plan = draft.policies.find((p) => p.id === id) ?? draft.policies[0];
  const dirty = useMemo(() => JSON.stringify(draft.policies) !== JSON.stringify(config.policies), [draft.policies, config.policies]);
  const usedBy = (pid: string) => riders.filter((r) => r.planId === pid).length;
  const nameClash = draft.policies.some((p) => p.id !== plan?.id && p.name.trim().toLowerCase() === plan?.name.trim().toLowerCase());
  const problem = draft.policies.some((p) => !p.name.trim()) ? "Every plan needs a name." : nameClash ? "Two plans share a name. Give each its own." : null;

  const patch = (fn: (p: PayPolicy) => PayPolicy) => setDraft((d) => ({ ...d, policies: d.policies.map((p) => (p.id === plan.id ? fn(p) : p)) }));
  const setAmount = (k: KpiKey, n: number) => patch((p) => ({ ...p, amounts: { ...p.amounts, [k]: n } as KpiAmounts }));

  const example = useMemo(() => {
    if (!plan) return null;
    const c = computeCommission(plan, TYPICAL);
    const ok = bonusEligibility(plan.eligibility, { verifiedTasks: TYPICAL.assignedVerified + TYPICAL.additionalVerified, score: c.score, confirmedCritical: 0, workingDays: 6 }).eligible;
    return { c, bonus: ok ? plan.standardBonus : 0, base: plan.baseDaily * 6 };
  }, [plan]);

  if (!plan || !example) return null;

  const save = () => {
    if (problem) return;
    const changed = draft.policies.filter((p) => JSON.stringify(p) !== JSON.stringify(config.policies.find((x) => x.id === p.id)));
    saveConfig(draft, { entity: "Pay plans", before: `${config.policies.length} plans`, after: changed.map((p) => p.name).join(", ") || `${draft.policies.length} plans`, reason: "Pay plan updated" });
    toast.success("Pay plans saved. New amounts apply from now on; payslips already made are not changed.");
  };

  const add = () => { const p = newPlan(draft.policies.length + 1); setDraft((d) => ({ ...d, policies: [...d.policies, p] })); setId(p.id); };
  const remove = () => {
    const rest = draft.policies.filter((p) => p.id !== plan.id);
    setDraft((d) => ({ ...d, policies: rest }));
    setId(rest[0]?.id ?? "");
  };

  return (
    <div className="space-y-4 pb-20">
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <aside aria-label="Pay plans" className="space-y-2">
          <p className="px-1 text-xs text-gray-500">A pay plan says what a rider can earn. Give each rider a plan when you enrol them.</p>
          {draft.policies.map((p) => (
            <button key={p.id} type="button" onClick={() => setId(p.id)} aria-pressed={p.id === plan.id} className={`w-full rounded-xl border p-3 text-left transition-all hover:-translate-y-0.5 ${p.id === plan.id ? "border-[#1658E5] bg-blue-50/70 shadow-lg shadow-blue-600/20" : "border-gray-200 bg-white shadow-sm hover:shadow-md"}`}>
              <span className="block text-sm font-medium text-gray-900">{p.name || "Unnamed plan"}</span>
              <span className="block text-xs text-gray-500">{naira(p.baseDaily)} a day · up to {naira(planMax(p.amounts))}</span>
              <span className="block text-[11px] text-gray-400">{usedBy(p.id)} {usedBy(p.id) === 1 ? "rider" : "riders"}</span>
            </button>
          ))}
          <button type="button" onClick={add} className={`${btnGhost} w-full justify-center`}><Plus className="h-4 w-4" /> New pay plan</button>
        </aside>

        <div className="space-y-4">
          <Panel title="The plan" bodyClassName="p-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label htmlFor="plan-name" className="mb-1 block text-xs font-medium text-gray-700">Plan name</label>
                <input id="plan-name" className={inputCls} value={plan.name} onChange={(e) => patch((p) => ({ ...p, name: e.target.value }))} />
              </div>
              <NumberBox id="base" label="Base pay" prefix="₦" suffix="a day worked" value={plan.baseDaily} onChange={(n) => patch((p) => ({ ...p, baseDaily: n }))} hint="Paid for every day they work, whatever the results." />
              <NumberBox id="bonus" label="Weekly bonus" prefix="₦" suffix="a week" value={plan.standardBonus} onChange={(n) => patch((p) => ({ ...p, standardBonus: n }))} hint="All or nothing. See the conditions below." />
            </div>
          </Panel>

          <Panel title="Commission" subtitle="Set the most they can earn a week for each thing. Use 0 to switch one off. The amounts do not have to add up to anything." bodyClassName="p-4">
            <ul className="divide-y divide-gray-100">
              {KPI_KEYS.map((k) => (
                <li key={k} className="grid items-center gap-3 py-3 md:grid-cols-[1fr_190px]">
                  <div>
                    <span className="inline-flex items-center gap-2 text-sm font-medium text-gray-900"><KpiGlyph k={k} />{KPI_META[k].label}</span>
                    <p className="mt-0.5 text-xs text-gray-500">{WHAT[k]}</p>
                  </div>
                  <NumberBox id={`amt-${k}`} label={`Up to, for ${KPI_META[k].short.toLowerCase()}`} prefix="₦" suffix="a week" value={plan.amounts[k]} onChange={(n) => setAmount(k, n)} />
                </li>
              ))}
            </ul>
            <div className="mt-2 flex items-center justify-between rounded-xl bg-gray-50 px-4 py-3 text-sm">
              <span className="text-gray-600">Most commission a rider can earn in a week</span>
              <Money value={planMax(plan.amounts)} className="text-lg font-semibold text-gray-900" />
            </div>
            <fieldset className="mt-4">
              <legend className="text-xs font-semibold text-gray-700">When there was nothing to count for one of them</legend>
              <div className="mt-2 grid gap-2 md:grid-cols-3">
                {NA_OPTIONS.map((o) => (
                  <label key={o.v} className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 ${plan.naRule === o.v ? "border-[#1658E5] bg-blue-50/50" : "border-gray-200"}`}>
                    <input type="radio" name="na" className="mt-1" checked={plan.naRule === o.v} onChange={() => patch((p) => ({ ...p, naRule: o.v }))} />
                    <span><span className="block text-sm font-medium text-gray-900">{o.label}</span><span className="block text-xs text-gray-500">{o.hint}</span></span>
                  </label>
                ))}
              </div>
            </fieldset>
          </Panel>

          <Panel title="To earn the weekly bonus" subtitle="The bonus is paid only when all four are true." bodyClassName="p-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <NumberBox id="e-tasks" label="Tasks finished and proved" value={plan.eligibility.minVerifiedTasks} onChange={(n) => patch((p) => ({ ...p, eligibility: { ...p.eligibility, minVerifiedTasks: n } }))} suffix="at least" />
              <NumberBox id="e-score" label="Share of commission earned" value={plan.eligibility.minKpiScore} onChange={(n) => patch((p) => ({ ...p, eligibility: { ...p.eligibility, minKpiScore: Math.min(100, n) } }))} suffix="% at least" />
              <NumberBox id="e-crit" label="Serious route issues" value={plan.eligibility.maxConfirmedCriticalViolations} onChange={(n) => patch((p) => ({ ...p, eligibility: { ...p.eligibility, maxConfirmedCriticalViolations: n } }))} suffix="at most" />
              <NumberBox id="e-days" label="Days worked" value={plan.eligibility.minWorkingDays} onChange={(n) => patch((p) => ({ ...p, eligibility: { ...p.eligibility, minWorkingDays: Math.min(7, n) } }))} suffix="at least" />
            </div>
          </Panel>

          <Panel title="Proof a task needs before it counts" bodyClassName="p-4">
            <div className="flex flex-wrap gap-2">
              {PROOFS.map(([v, label]) => {
                const on = plan.evidence.includes(v);
                return (
                  <label key={v} className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium ${on ? "border-[#1658E5] bg-blue-50 text-[#1658E5]" : "border-gray-200 text-gray-600"}`}>
                    <input type="checkbox" className="sr-only" checked={on} onChange={() => patch((p) => ({ ...p, evidence: on ? p.evidence.filter((x) => x !== v) : [...p.evidence, v] }))} />
                    {label}
                  </label>
                );
              })}
            </div>
          </Panel>

          <Panel title="What a good week pays" subtitle="Example: 17 of 20 assigned tasks, 4 of 6 extra, 72 of 80 km on route, 18 of 21 on time, 6 days worked." bodyClassName="p-4">
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-gray-600">Base pay (6 days)</dt><dd><Money value={example.base} /></dd></div>
              {example.c.lines.map((l) => (
                <div key={l.key} className="flex justify-between text-xs"><dt className="text-gray-500">{KPI_META[l.key].short}</dt><dd><Money value={l.earned} /></dd></div>
              ))}
              <div className="flex justify-between"><dt className="text-gray-600">Commission</dt><dd><Money value={example.c.commission} /></dd></div>
              <div className="flex justify-between"><dt className="text-gray-600">Bonus</dt><dd><Money value={example.bonus} /></dd></div>
              <div className="flex justify-between border-t border-gray-100 pt-2 font-semibold text-gray-900"><dt>Total for the week</dt><dd><Money value={example.base + example.c.commission + example.bonus} /></dd></div>
            </dl>
          </Panel>

          <div className="flex justify-end">
            <button type="button" className="inline-flex items-center gap-1.5 text-xs font-medium text-red-600 hover:underline disabled:cursor-not-allowed disabled:text-gray-300 disabled:no-underline" disabled={usedBy(plan.id) > 0 || draft.policies.length < 2} onClick={remove} title={usedBy(plan.id) > 0 ? "Riders are using this plan. Move them to another plan first." : undefined}>
              <Trash2 className="h-3.5 w-3.5" /> Delete this plan{usedBy(plan.id) > 0 ? ` (${usedBy(plan.id)} riders use it)` : ""}
            </button>
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_-8px_rgba(16,24,40,0.15)] backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <p className={`text-xs ${problem ? "text-red-600" : "text-gray-500"}`}>{problem ?? (dirty ? "You have changes that are not saved yet." : "Everything is saved.")}</p>
          <span className="flex gap-2">
            <button type="button" className={btnGhost} disabled={!dirty} onClick={() => { setDraft({ ...draft, policies: config.policies }); setId(config.policies[0]?.id ?? ""); }}>Discard changes</button>
            <button type="button" className={btnPrimary} disabled={!dirty || !!problem} onClick={save}>Save pay plans</button>
          </span>
        </div>
      </div>
    </div>
  );
}
