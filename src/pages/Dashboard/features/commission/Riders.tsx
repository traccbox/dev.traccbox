import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useStaffData } from "@/api/settingsApi/hooks/useStaffData";
import { naira, planMax } from "@/api/commission/calc";
import { SAMPLE_TEAM, SUPERVISORS } from "@/api/commission/sampleData";
import { isSalesRep, staffListFrom, toTeamMember, type TeamMember } from "@/api/commission/staff";
import type { VehicleCategory } from "@/api/commission/types";
import { useCommission, type EnrolDetails } from "./store";
import { Avatar, BASE, Drawer, Empty, Money, Panel, Pill, ScoreRing, areaCls, btnDanger, btnGhost, btnPrimary, inputCls, selectCls } from "./ui";

const VEHICLES: Array<[VehicleCategory, string]> = [["motorcycle", "Motorcycle"], ["van", "Van"], ["truck", "Truck"]];

/** Sales reps from the team list. Falls back to sample people until the team API has any. */
function useSalesReps(): { reps: TeamMember[]; sample: boolean; loading: boolean } {
  const { user, staff } = useAuth();
  const companyId = staff?.company_id || user?.id || "";
  const { data, isLoading } = useStaffData(companyId);
  return useMemo(() => {
    const real = staffListFrom(data).map(toTeamMember).filter((m): m is TeamMember => !!m);
    const sample = real.length === 0;
    return { reps: (sample ? SAMPLE_TEAM : real).filter((m) => isSalesRep(m.role)), sample, loading: isLoading };
  }, [data, isLoading]);
}

export default function Riders() {
  const { riders, evals, config } = useCommission();
  const { reps, sample, loading } = useSalesReps();
  const [params, setParams] = useSearchParams();
  const show = params.get("show") ?? "";
  const help = params.get("band") === "help";
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<TeamMember | null>(null);

  const enrolled = (id: string) => riders.find((r) => r.id === id);
  const rows = reps
    .filter((m) => (show === "enrolled" ? !!enrolled(m.id) : show === "not" ? !enrolled(m.id) : true))
    .filter((m) => !help || (enrolled(m.id) && evals[m.id].current.score < 60))
    .filter((m) => !q || `${m.name} ${m.email} ${m.phone}`.toLowerCase().includes(q.toLowerCase()));
  const nEnrolled = reps.filter((m) => enrolled(m.id)).length;
  const set = (v: string) => { const n = new URLSearchParams(params); if (v) n.set("show", v); else n.delete("show"); n.delete("band"); setParams(n); };

  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden border-0 bg-gradient-to-br from-[#1658E5] via-[#1a63f0] to-[#0b3ea8] text-white shadow-xl shadow-blue-700/25" bodyClassName="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-2xl">
            <h2 className="text-lg font-semibold text-white">Your sales reps</h2>
            <p className="mt-1 text-sm text-blue-100">
              Everyone on your team with the Sales Rep role is listed here. <b>Enrol</b> a sales rep to pay them commission. They keep using the same sales app, and it
              starts showing their earnings, what each task is worth and their payslips. Add new people in{" "}
              <Link to="/dashboard/settings/team" className="font-semibold text-white underline underline-offset-2">Team management</Link>.
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-5 py-3 text-right text-xs text-blue-100 backdrop-blur"><span className="font-outfit text-4xl font-semibold text-white">{nEnrolled}</span><span className="block">of {reps.length} enrolled</span></div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-white/20 pt-4">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, email or phone" aria-label="Search sales reps" className={`${inputCls} pl-9`} />
          </div>
          <div className="flex gap-1.5 text-xs font-medium">
            {([["", `Everyone ${reps.length}`], ["enrolled", `Enrolled ${nEnrolled}`], ["not", `Not enrolled ${reps.length - nEnrolled}`]] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={show === v && !help} onClick={() => set(v)} className={`rounded-full px-3 py-1 transition-colors ${show === v && !help ? "bg-white text-[#1658E5] shadow" : "bg-white/15 text-white hover:bg-white/25"}`}>{label}</button>
            ))}
            {help && <button type="button" onClick={() => set("")} className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">Needs help · clear</button>}
          </div>
        </div>
      </Panel>

      <Panel bodyClassName="p-0">
        {loading ? (
          <div className="p-8 text-center text-sm text-gray-500">Loading your team…</div>
        ) : rows.length === 0 ? (
          <Empty
            title={reps.length === 0 ? "No sales reps yet" : "Nobody matches"}
            hint={reps.length === 0 ? "Add a staff member with the Sales Rep role in Team management and they will appear here." : "Try another filter or clear the search."}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs text-gray-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sales rep</th>
                  <th className="px-2 py-2.5 font-medium">Commission</th>
                  <th className="px-2 py-2.5 font-medium">Pay plan</th>
                  <th className="px-2 py-2.5 font-medium">This week</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((m) => {
                  const r = enrolled(m.id);
                  const e = r ? evals[r.id].current : null;
                  const plan = r ? config.policies.find((p) => p.id === r.planId) : null;
                  return (
                    <tr key={m.id} className="transition-colors hover:bg-blue-50/40">
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={m.name} size={32} />
                          <span>
                            {r ? <Link to={`${BASE}/riders/${r.id}`} className="block font-medium text-gray-900 hover:text-[#1658E5]">{m.name}</Link> : <span className="block font-medium text-gray-900">{m.name}</span>}
                            <span className="block text-xs text-gray-500">{m.phone || m.email || "No contact details"}</span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2 py-3">{r ? <Pill tone="green">Enrolled</Pill> : <Pill tone="gray">Not enrolled</Pill>}</td>
                      <td className="px-2 py-3 text-gray-700">{plan ? <span>{plan.name}<span className="block text-xs text-gray-400">up to {naira(planMax(plan.amounts))} commission</span></span> : <span className="text-gray-300">—</span>}</td>
                      <td className="px-2 py-3">
                        {e ? (
                          <span className="flex items-center gap-3"><ScoreRing score={e.score} size={36} /><span><Money value={e.pay.total} className="font-semibold text-gray-900" /><span className="block text-[11px] text-gray-400">earned so far</span></span></span>
                        ) : <span className="text-gray-300">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button type="button" className={r ? btnGhost : btnPrimary} onClick={() => setEditing(m)}>{r ? "Edit details" : "Enrol"}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
      {sample && <p className="text-xs text-gray-400">These people are examples. Your real sales reps appear here once they are added in Team management.</p>}

      <EnrolDrawer member={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function EnrolDrawer({ member, onClose }: { member: TeamMember | null; onClose: () => void }) {
  return <Drawer open={!!member} onClose={onClose} title={member?.name ?? ""} subtitle={member?.role} footer={null}>{member ? <EnrolForm key={member.id} member={member} onClose={onClose} /> : null}</Drawer>;
}

function EnrolForm({ member, onClose }: { member: TeamMember; onClose: () => void }) {
  const { riders, config, enrol, updateRider, unenrol, supervisors } = useCommission();
  const rider = riders.find((r) => r.id === member.id);
  const [d, setD] = useState<EnrolDetails>(() => ({
    planId: rider?.planId ?? config.policies[0]?.id ?? "",
    category: rider?.category ?? "motorcycle",
    vehicleReg: rider?.vehicleReg ?? "",
    supervisorId: rider?.supervisorId ?? SUPERVISORS[0].id,
    bankName: rider?.bankName ?? "",
    accountNumber: rider?.accountNumber ?? "",
    accountName: rider?.accountName ?? member.name.toUpperCase(),
  }));
  const [removing, setRemoving] = useState(false);
  const [why, setWhy] = useState("");
  const plan = config.policies.find((p) => p.id === d.planId);
  const upd = <K extends keyof EnrolDetails>(k: K, v: EnrolDetails[K]) => setD((x) => ({ ...x, [k]: v }));
  const badAccount = d.accountNumber !== "" && !/^\d{10}$/.test(d.accountNumber);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!plan || badAccount) return;
    if (rider) updateRider(rider.id, d); else enrol(member, d);
    onClose();
  };

  return (
    <form onSubmit={save} className="space-y-5 p-5">
      <p className="text-xs text-gray-600">
        {rider ? "This person is enrolled. Change anything below and save." : "Choose how this person is paid. When you save, their sales app starts showing earnings, task values and payslips."}
      </p>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-gray-700">How they are paid</h3>
        <select aria-label="Pay plan" className={selectCls} value={d.planId} onChange={(e) => upd("planId", e.target.value)}>
          {config.policies.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
        {plan && (
          <p className="rounded-xl bg-gray-50 px-3 py-2 text-xs text-gray-600">
            {naira(plan.baseDaily)} a day, up to {naira(planMax(plan.amounts))} commission and a {naira(plan.standardBonus)} bonus a week.{" "}
            <Link to={`${BASE}/plans`} className="font-medium text-[#1658E5] hover:underline">Change pay plans</Link>
          </p>
        )}
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-gray-700">Vehicle</h3>
        <div className="grid grid-cols-2 gap-2">
          <select aria-label="Vehicle type" className={selectCls} value={d.category} onChange={(e) => upd("category", e.target.value as VehicleCategory)}>
            {VEHICLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
          <input aria-label="Registration number" className={inputCls} placeholder="Registration number" value={d.vehicleReg} onChange={(e) => upd("vehicleReg", e.target.value)} />
        </div>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-gray-700">Who checks their work</h3>
        <select aria-label="Supervisor" className={selectCls} value={d.supervisorId} onChange={(e) => upd("supervisorId", e.target.value)}>
          {supervisors.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </section>

      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-gray-700">Where to send their pay</h3>
        <p className="text-[11px] text-gray-500">Payment is made by hand for now. These details go on the pay list.</p>
        <input aria-label="Bank name" className={inputCls} placeholder="Bank name" value={d.bankName} onChange={(e) => upd("bankName", e.target.value)} />
        <input aria-label="Account number" inputMode="numeric" className={`${inputCls} ${badAccount ? "border-red-400" : ""}`} placeholder="Account number (10 digits)" value={d.accountNumber} onChange={(e) => upd("accountNumber", e.target.value.replace(/\D/g, "").slice(0, 10))} />
        {badAccount && <p className="text-xs text-red-600">An account number has 10 digits.</p>}
        <input aria-label="Account name" className={inputCls} placeholder="Account name" value={d.accountName} onChange={(e) => upd("accountName", e.target.value)} />
      </section>

      <div className="flex flex-wrap items-center gap-2 border-t border-gray-100 pt-4">
        <button type="submit" className={btnPrimary} disabled={!plan || badAccount}>{rider ? "Save changes" : "Enrol as rider"}</button>
        <button type="button" className={btnGhost} onClick={onClose}>Cancel</button>
        {rider && !removing && <button type="button" className="ml-auto text-xs font-medium text-red-600 hover:underline" onClick={() => setRemoving(true)}>Stop commission</button>}
      </div>
      {removing && rider && (
        <div className="space-y-2 rounded-xl border border-red-200 bg-red-50/50 p-3">
          <label htmlFor="stop-why" className="block text-xs font-medium text-red-900">Why is commission stopping? They stay a sales rep, and past payslips are kept.</label>
          <textarea id="stop-why" rows={2} className={areaCls} value={why} onChange={(e) => setWhy(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" className={btnDanger} disabled={!why.trim()} onClick={() => { unenrol(rider.id, why.trim()); onClose(); }}>Stop commission</button>
            <button type="button" className={btnGhost} onClick={() => setRemoving(false)}>Cancel</button>
          </div>
        </div>
      )}
    </form>
  );
}
