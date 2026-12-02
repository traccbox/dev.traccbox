import React, { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Download, Lock, Plus, Search } from "lucide-react";
import { KPI_META, naira } from "@/api/commission/calc";
import { PREVIOUS_CYCLE, policyFor } from "@/api/commission/sampleData";
import { KPI_KEYS, type PaymentStatus, type Statement } from "@/api/commission/types";
import { NEXT_STATUS, statementTotal, useCommission } from "./store";
import { downloadStatement } from "./statementPdf";
import {
  Avatar, BASE, Drawer, Empty, KpiGlyph, Money, PAYMENT_META, Panel, PaymentPill, WhyBox, areaCls, btnDanger, btnGhost,
  btnPrimary, day, inputCls, when,
} from "./ui";

const FILTERS: PaymentStatus[] = ["awaiting_verification", "pending_approval", "approved", "processing", "paid", "failed", "reversed"];
const stepLabel = (from: PaymentStatus, to: PaymentStatus) =>
  ({ awaiting_verification: "Mark verified", pending_approval: "Approve", approved: "Send to bank", processing: to === "paid" ? "Mark paid" : "Mark failed", failed: "Retry payment", paid: "Reverse payment" } as Partial<Record<PaymentStatus, string>>)[from] ?? "Continue";

export default function Payments() {
  const { statements, riders, moveStatement, moveMany, adjust, approvalBlock, canApprove, me, config } = useCommission();
  const [params, setParams] = useSearchParams();
  const status = (params.get("status") as PaymentStatus | null) ?? "";
  const open = params.get("statement");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<string[]>([]);

  const rider = (id: string) => riders.find((r) => r.id === id)!;
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f, statements.filter((s) => s.status === f).length])) as Record<PaymentStatus, number>, [statements]);
  const rows = statements
    .filter((s) => !status || s.status === status)
    .filter((s) => !q || `${rider(s.riderId).name} ${s.reference}`.toLowerCase().includes(q.toLowerCase()));
  const selected = statements.find((s) => s.id === open);
  const pickable = rows.filter((s) => NEXT_STATUS[s.status].length && s.status !== "processing" && s.status !== "paid" && s.status !== "failed");
  const picks = rows.filter((s) => picked.includes(s.id));
  const bulkStatus = picks[0]?.status;
  const bulkTo = bulkStatus ? NEXT_STATUS[bulkStatus][0] : undefined;
  const bulkBlock = picks.map((s) => (s.status === "pending_approval" ? approvalBlock(s) : null)).find(Boolean) ?? null;
  const mixed = picks.some((s) => s.status !== bulkStatus);

  const setStatus = (s: string) => { const next = new URLSearchParams(params); if (s) next.set("status", s); else next.delete("status"); next.delete("statement"); setParams(next); setPicked([]); };
  const openStatement = (id: string | null) => { const next = new URLSearchParams(params); if (id) next.set("statement", id); else next.delete("statement"); setParams(next); };
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  return (
    <div className="space-y-4">
      <Panel bodyClassName="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setStatus("")} aria-pressed={!status} className={`rounded-full px-3 py-1 text-xs font-medium ${!status ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>All {statements.length}</button>
          {FILTERS.map((f) => (
            <button key={f} type="button" aria-pressed={status === f} onClick={() => setStatus(f)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${status === f ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-700 hover:bg-gray-200"}`}>
              {PAYMENT_META[f].label} <span className={status === f ? "text-white/70" : "text-gray-400"}>{counts[f]}</span>
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by rider or reference" aria-label="Search statements" className={`${inputCls} pl-9`} />
          </div>
          <span className="text-xs text-gray-500">{PREVIOUS_CYCLE.label} · {config.approval.cycle} cycle</span>
        </div>
        {status && <p className="mt-2 text-xs text-gray-500">{PAYMENT_META[status].hint}</p>}
      </Panel>

      {picks.length > 0 && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm shadow-sm" role="region" aria-label="Bulk action">
          <span className="font-medium text-blue-900">{picks.length} selected · <Money value={picks.reduce((s, x) => s + statementTotal(x), 0)} /></span>
          {bulkTo && !mixed && <button type="button" className={btnPrimary} disabled={!!bulkBlock} onClick={() => { moveMany(picks.map((s) => s.id), bulkTo); setPicked([]); }}>{stepLabel(bulkStatus!, bulkTo)} {picks.length}</button>}
          {mixed && <span className="text-xs text-amber-800">Pick statements with the same status to act on them together.</span>}
          {bulkBlock && <span className="text-xs text-amber-800">{bulkBlock}</span>}
          <button type="button" className="ml-auto text-xs font-medium text-blue-800 hover:underline" onClick={() => setPicked([])}>Clear</button>
        </div>
      )}

      <Panel bodyClassName="p-0">
        {rows.length === 0 ? <Empty title="No statements here" hint="Try another status or clear the search." /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-gray-100 text-xs text-gray-500">
                <tr>
                  <th className="w-10 px-4 py-2.5"><input type="checkbox" aria-label="Select all" checked={pickable.length > 0 && pickable.every((s) => picked.includes(s.id))} onChange={(e) => setPicked(e.target.checked ? pickable.map((s) => s.id) : [])} /></th>
                  <th className="px-2 py-2.5 font-medium">Rider or driver</th>
                  <th className="px-2 py-2.5 text-right font-medium">Base</th>
                  <th className="px-2 py-2.5 text-right font-medium">Bonus</th>
                  <th className="px-2 py-2.5 text-right font-medium">Commission</th>
                  <th className="px-2 py-2.5 text-right font-medium">Adjusted</th>
                  <th className="px-2 py-2.5 text-right font-medium">Total payable</th>
                  <th className="px-2 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((s) => {
                  const r = rider(s.riderId);
                  const adj = s.adjustments.reduce((t, a) => t + a.amount, 0);
                  const canPick = pickable.some((x) => x.id === s.id);
                  return (
                    <tr key={s.id} className="cursor-pointer hover:bg-gray-50/70" onClick={() => openStatement(s.id)}>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>{canPick && <input type="checkbox" aria-label={`Select ${r.name}`} checked={picked.includes(s.id)} onChange={() => toggle(s.id)} />}</td>
                      <td className="px-2 py-3">
                        <span className="flex items-center gap-3">
                          <Avatar name={r.name} size={30} />
                          <span><span className="block font-medium text-gray-900">{r.name}</span><span className="block text-xs text-gray-500">{s.reference}</span></span>
                        </span>
                      </td>
                      <td className="px-2 py-3 text-right tabular-nums text-gray-700">{naira(s.base)}</td>
                      <td className="px-2 py-3 text-right tabular-nums text-gray-700">{s.bonusEligible ? naira(s.bonus) : <span className="text-gray-400" title="Not earned this cycle">not earned</span>}</td>
                      <td className="px-2 py-3 text-right tabular-nums text-gray-700">{naira(s.commission)}</td>
                      <td className="px-2 py-3 text-right tabular-nums">{adj ? <Money value={adj} signed className={adj > 0 ? "text-emerald-700" : "text-red-600"} /> : <span className="text-gray-300">—</span>}</td>
                      <td className="px-2 py-3 text-right"><Money value={statementTotal(s)} className="font-semibold text-gray-900" /></td>
                      <td className="px-2 py-3"><PaymentPill status={s.status} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="border-t border-gray-100 px-4 py-2.5 text-xs text-gray-500">{rows.length} statements · <Money value={rows.reduce((s, x) => s + statementTotal(x), 0)} className="font-semibold text-gray-700" /> in total</div>
      </Panel>

      <StatementDrawer
        statement={selected}
        onClose={() => openStatement(null)}
        riderName={selected ? rider(selected.riderId).name : ""}
        onMove={(to, note) => selected && moveStatement(selected.id, to, note)}
        onAdjust={(label, amount, reason) => selected && adjust(selected.id, label, amount, reason)}
        block={selected ? approvalBlock(selected) : null}
        canApprove={canApprove}
        me={me}
        onDownload={() => selected && downloadStatement(selected, rider(selected.riderId))}
        baseRate={selected ? policyFor(rider(selected.riderId), config.policies).baseDaily : 0}
        riderId={selected?.riderId}
      />
    </div>
  );
}

function StatementDrawer({ statement: s, onClose, riderName, onMove, onAdjust, block, canApprove, me, onDownload, baseRate, riderId }: {
  statement?: Statement; onClose: () => void; riderName: string; onMove: (to: PaymentStatus, note?: string) => void;
  onAdjust: (label: string, amount: number, reason: string) => void; block: string | null; canApprove: boolean; me: string;
  onDownload: () => void; baseRate: number; riderId?: string;
}) {
  const [adjusting, setAdjusting] = useState(false);
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const [reversal, setReversal] = useState(false);
  const [why, setWhy] = useState("");
  React.useEffect(() => { setAdjusting(false); setReversal(false); setLabel(""); setAmount(""); setReason(""); setWhy(""); }, [s?.id]);
  if (!s) return <Drawer open={false} onClose={onClose} title="" children={null} />;

  const next = NEXT_STATUS[s.status];
  const locked = s.status === "paid" || s.status === "processing" || s.status === "reversed";
  const gated = s.status === "pending_approval" || s.status === "awaiting_verification";
  const primaryBlocked = s.status === "pending_approval" ? block : s.status === "approved" || s.status === "processing" || s.status === "failed" ? (canApprove ? null : "Only finance can do this.") : null;
  const validAdj = label.trim() && Number(amount) !== 0 && !Number.isNaN(Number(amount)) && reason.trim();
  const flow: PaymentStatus[] = ["awaiting_verification", "pending_approval", "approved", "processing", "paid"];
  const done = new Set(s.history.map((h) => h.status));

  return (
    <Drawer
      open
      onClose={onClose}
      title={riderName}
      subtitle={`${s.reference} · ${day(`${s.periodStart}T00:00:00Z`)} – ${day(`${s.periodEnd}T00:00:00Z`)}`}
      footer={
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btnGhost} onClick={onDownload}><Download className="h-4 w-4" /> Download statement</button>
          {next.length > 0 && s.status !== "paid" && (
            <>
              {s.status === "processing" ? (
                <>
                  <button type="button" className={btnPrimary} disabled={!!primaryBlocked} onClick={() => onMove("paid")}>Mark paid</button>
                  <button type="button" className={btnDanger} disabled={!!primaryBlocked} onClick={() => onMove("failed", "Bank did not confirm the transfer.")}>Mark failed</button>
                </>
              ) : (
                <button type="button" className={btnPrimary} disabled={!!primaryBlocked} onClick={() => onMove(next[0])}>{stepLabel(s.status, next[0])}</button>
              )}
            </>
          )}
          {s.status === "paid" && <button type="button" className={btnDanger} onClick={() => setReversal(true)}>Reverse payment</button>}
        </div>
      }
    >
      <div className="space-y-5 p-5">
        <div className="flex items-center justify-between">
          <PaymentPill status={s.status} />
          {riderId && <Link to={`${BASE}/riders/${riderId}`} className="text-xs font-medium text-[#1658E5] hover:underline">Open profile</Link>}
        </div>
        {primaryBlocked && next.length > 0 && <WhyBox><b>Why you can't do this:</b> {primaryBlocked}</WhyBox>}
        {locked && s.status !== "reversed" && <div className="flex items-start gap-2 rounded-xl bg-gray-100 px-3 py-2 text-xs text-gray-600"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> This record is locked. Amounts can't be edited once payment starts. To correct a paid statement, reverse it and the reason is kept in the audit log.</div>}

        <section aria-label="Pay slip" className="overflow-hidden rounded-2xl border border-gray-200">
          <dl className="divide-y divide-gray-100 text-sm">
            <Line k="Base payment" hint={baseRate ? `${naira(baseRate)} a day` : undefined} v={s.base} />
            <Line k="Standard bonus" hint={s.bonusEligible ? "All conditions met" : "Conditions not met, so nothing is added"} v={s.bonus} muted={!s.bonusEligible} />
            <div className="bg-gray-50/60 px-4 py-2.5">
              <div className="flex items-center justify-between"><dt className="font-medium text-gray-900">Commission earned</dt><dd><Money value={s.commission} className="font-semibold text-gray-900" /></dd></div>
              <ul className="mt-1.5 space-y-1">
                {KPI_KEYS.map((k) => (
                  <li key={k} className="flex items-center justify-between text-xs text-gray-600"><span className="inline-flex items-center gap-1.5"><KpiGlyph k={k} size={12} />{KPI_META[k].short}</span><Money value={s.commissionByKpi[k]} /></li>
                ))}
              </ul>
            </div>
            {s.other !== 0 && <Line k="Other approved earnings" v={s.other} />}
            {s.adjustments.map((a) => (
              <div key={a.id} className="px-4 py-2.5">
                <div className="flex items-center justify-between"><dt className="font-medium text-gray-900">{a.label}</dt><dd><Money value={a.amount} signed className={a.amount > 0 ? "text-emerald-700" : "text-red-600"} /></dd></div>
                <p className="mt-0.5 text-xs text-gray-500">{naira(a.originalTotal)} → {naira(a.newTotal)} · {a.by} · {when(a.at)}</p>
                <p className="text-xs text-gray-600">{a.reason}</p>
              </div>
            ))}
            <div className="flex items-center justify-between bg-gray-900 px-4 py-3 text-white"><dt className="text-sm font-medium">Total payable</dt><dd><Money value={statementTotal(s)} className="text-xl font-semibold" /></dd></div>
          </dl>
        </section>

        {!locked && (
          <section aria-label="Adjustment">
            {!adjusting ? (
              <button type="button" className={btnGhost} onClick={() => setAdjusting(true)}><Plus className="h-4 w-4" /> Add an adjustment</button>
            ) : (
              <form className="space-y-2 rounded-xl border border-gray-200 p-3" onSubmit={(e) => { e.preventDefault(); if (validAdj) { onAdjust(label.trim(), Number(amount), reason.trim()); setAdjusting(false); setLabel(""); setAmount(""); setReason(""); } }}>
                <p className="text-xs text-gray-500">The old total, new total, your name and the reason are all recorded. {gated && "You will not be able to approve this statement yourself afterwards."}</p>
                <div className="grid grid-cols-2 gap-2">
                  <div><label htmlFor="adj-label" className="mb-1 block text-xs font-medium text-gray-700">What for</label><input id="adj-label" className={inputCls} value={label} onChange={(e) => setLabel(e.target.value)} /></div>
                  <div><label htmlFor="adj-amount" className="mb-1 block text-xs font-medium text-gray-700">Amount (use − to deduct)</label><input id="adj-amount" className={inputCls} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
                </div>
                <div><label htmlFor="adj-reason" className="mb-1 block text-xs font-medium text-gray-700">Reason</label><textarea id="adj-reason" rows={2} className={areaCls} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
                <div className="flex gap-2"><button type="submit" className={btnPrimary} disabled={!validAdj}>Save adjustment</button><button type="button" className={btnGhost} onClick={() => setAdjusting(false)}>Cancel</button></div>
              </form>
            )}
          </section>
        )}

        {reversal && (
          <form className="space-y-2 rounded-xl border border-red-200 bg-red-50/50 p-3" onSubmit={(e) => { e.preventDefault(); if (why.trim()) { onMove("reversed", why.trim()); setReversal(false); } }}>
            <label htmlFor="rev-why" className="block text-xs font-medium text-red-900">Why is this payment being reversed?</label>
            <textarea id="rev-why" rows={2} className={areaCls} value={why} onChange={(e) => setWhy(e.target.value)} />
            <div className="flex gap-2"><button type="submit" className={btnDanger} disabled={!why.trim()}>Reverse payment</button><button type="button" className={btnGhost} onClick={() => setReversal(false)}>Cancel</button></div>
          </form>
        )}

        <section aria-label="Progress">
          <h3 className="mb-2 text-xs font-semibold text-gray-700">Where this payment is</h3>
          <ol className="space-y-2.5">
            {flow.map((f) => {
              const ev = [...s.history].reverse().find((h) => h.status === f);
              return (
                <li key={f} className="flex items-start gap-2.5">
                  <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${ev ? "bg-[#1658E5]" : "border border-gray-300 bg-white"}`} />
                  <span className="text-sm"><span className={ev ? "font-medium text-gray-900" : "text-gray-400"}>{PAYMENT_META[f].label}</span>{ev && <span className="block text-xs text-gray-500">{ev.by} · {when(ev.at)}{ev.note ? ` · ${ev.note}` : ""}</span>}</span>
                </li>
              );
            })}
            {(done.has("failed") || done.has("reversed")) && s.history.filter((h) => h.status === "failed" || h.status === "reversed").map((h) => (
              <li key={h.at} className="flex items-start gap-2.5"><span className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-red-500" /><span className="text-sm"><span className="font-medium text-red-700">{PAYMENT_META[h.status].label}</span><span className="block text-xs text-gray-500">{h.by} · {when(h.at)}{h.note ? ` · ${h.note}` : ""}</span></span></li>
            ))}
          </ol>
          {s.transactionRef && <p className="mt-3 text-xs text-gray-500">Transaction reference <b className="font-mono text-gray-800">{s.transactionRef}</b></p>}
        </section>
        <p className="text-[11px] text-gray-400">Signed in as {me}.</p>
      </div>
    </Drawer>
  );
}

const Line: React.FC<{ k: string; v: number; hint?: string; muted?: boolean }> = ({ k, v, hint, muted }) => (
  <div className="flex items-center justify-between px-4 py-2.5">
    <dt><span className={`font-medium ${muted ? "text-gray-400" : "text-gray-900"}`}>{k}</span>{hint && <span className="block text-xs text-gray-500">{hint}</span>}</dt>
    <dd><Money value={v} className={muted ? "text-gray-400" : "font-semibold text-gray-900"} /></dd>
  </div>
);
