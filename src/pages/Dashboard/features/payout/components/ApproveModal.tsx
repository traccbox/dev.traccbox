import React, { useState } from "react";
import { BadgeCheck, Loader2, X } from "lucide-react";
import { useApprovePayout } from "@/api/payout/hooks";
import type { DailyPayout } from "@/api/payout/types";
import { money } from "@/api/payout/utils";

interface Props {
  payout: DailyPayout | null;
  onClose: () => void;
}

export default function ApproveModal({ payout, onClose }: Props) {
  if (!payout) return null;
  return <ApproveForm key={payout.id} payout={payout} onClose={onClose} />;
}

function ApproveForm({ payout, onClose }: { payout: DailyPayout; onClose: () => void }) {
  const approve = useApprovePayout();
  const [note, setNote] = useState("");

  return (
    <div className="fixed inset-0 !m-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <form
        role="dialog"
        aria-modal="true"
        aria-label="Approve payout"
        onSubmit={(e) => {
          e.preventDefault();
          approve.mutate({ payoutId: payout.id, note: note.trim() || undefined }, { onSuccess: onClose });
        }}
        className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200 text-xs"
      >
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <BadgeCheck className="w-5 h-5 text-blue-400" />
            <h3 className="font-bold text-base tracking-wide">Approve Payout</h3>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-700">
            Approve <b>{money(payout.amount)}</b> for <b>{payout.worker_name || payout.worker?.name || payout.worker_id}</b>
            {payout.date ? ` (${payout.date})` : ""}?
          </p>
          <div>
            <label htmlFor="approve-note" className="block font-bold text-slate-700 uppercase tracking-wider mb-1">Note (optional)</label>
            <textarea id="approve-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3.5 py-2.5 border rounded-xl bg-slate-50 text-slate-900 text-sm focus:ring-2 focus:ring-blue-500 outline-none" />
          </div>
          <div className="pt-4 flex justify-end gap-3 border-t">
            <button type="button" onClick={onClose} className="px-5 py-2.5 border rounded-xl text-slate-700 font-bold hover:bg-slate-50 cursor-pointer">Cancel</button>
            <button type="submit" disabled={approve.isPending} className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl flex items-center gap-2 cursor-pointer disabled:opacity-50">
              {approve.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Approve
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
