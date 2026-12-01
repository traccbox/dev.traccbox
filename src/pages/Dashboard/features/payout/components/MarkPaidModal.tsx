import React, { useState } from "react";
import { X, CheckCircle2, CreditCard, Loader2 } from "lucide-react";
import { useMarkPayoutPaid } from "@/api/payout/hooks";
import type { DailyPayout, PaymentMethod } from "@/api/payout/types";
import { money } from "@/api/payout/utils";

interface Props {
  open: boolean;
  payout?: DailyPayout | null;
  onClose: () => void;
}

/** Mounted per payout, so a reference typed for one worker never carries to the next. */
export default function MarkPaidModal({ open, payout, onClose }: Props) {
  if (!open || !payout) return null;
  return <MarkPaidForm key={payout.id} payout={payout} onClose={onClose} />;
}

function MarkPaidForm({ payout, onClose }: { payout: DailyPayout; onClose: () => void }) {
  const markPaidMutation = useMarkPayoutPaid();
  const [method, setMethod] = useState<PaymentMethod | "">(
    payout.payment_method || payout.worker?.payment_method || "",
  );
  const [paymentRef, setPaymentRef] = useState("");
  const [note, setNote] = useState("");
  const referenceRequired = method === "transfer";

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!method || (referenceRequired && !paymentRef.trim())) return;
    markPaidMutation.mutate(
      {
        payoutId: payout.id,
        paymentMethod: method,
        paymentReference: paymentRef.trim() || undefined,
        note: note.trim() || undefined,
      },
      { onSuccess: onClose },
    );
  };

  const field = "w-full px-3.5 py-2.5 border rounded-xl bg-slate-50 text-slate-900 text-sm focus:ring-2 focus:ring-emerald-500 outline-none";
  const label = "block font-bold text-slate-700 uppercase tracking-wider mb-1";

  return (
    <div className="fixed inset-0 !m-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-label="Record payment" className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden border border-slate-200 my-8">
        <div className="flex items-center justify-between px-6 py-4 bg-slate-900 text-white">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <h3 className="font-bold text-base tracking-wide">Record Payment</h3>
          </div>
          <button type="button" aria-label="Close" onClick={onClose} className="p-1 hover:bg-slate-800 rounded-lg text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 text-xs">
          <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-emerald-950">
            <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">Worker Payout Confirmation</div>
            <div className="text-lg font-black text-slate-900 mt-1">{payout.worker_name || payout.worker?.name || payout.worker_id}</div>
            <div className="flex justify-between items-center mt-2 text-xs font-semibold">
              <span className="text-slate-600">Calculated Pay:</span>
              <span className="text-emerald-700 font-extrabold text-base">{money(payout.amount)}</span>
            </div>
          </div>

          <div>
            <label htmlFor="paid-method" className={label}>Payment Method *</label>
            <select id="paid-method" required value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)} className={field}>
              <option value="" disabled>Select how it was paid</option>
              <option value="transfer">Bank transfer</option>
              <option value="cash">Cash</option>
            </select>
          </div>

          <div>
            <label htmlFor="paid-ref" className={`${label} flex items-center gap-1`}>
              <CreditCard className="w-3.5 h-3.5 text-blue-600" />
              Transaction Reference {referenceRequired ? "*" : "(optional)"}
            </label>
            <input id="paid-ref" type="text" required={referenceRequired} value={paymentRef} onChange={(e) => setPaymentRef(e.target.value)} className={`${field} font-mono`} />
            <p className="text-[10px] text-slate-500 mt-1">
              Enter the bank transaction ID, cash voucher number or payment receipt code.
            </p>
          </div>

          <div>
            <label htmlFor="paid-note" className={label}>Note (optional)</label>
            <textarea id="paid-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={field} />
          </div>

          <div className="pt-4 flex justify-end gap-3 border-t">
            <button type="button" onClick={onClose} className="px-5 py-2.5 border rounded-xl text-slate-700 font-bold hover:bg-slate-50 cursor-pointer">Cancel</button>
            <button type="submit" disabled={markPaidMutation.isPending} className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center gap-2 shadow-md cursor-pointer disabled:opacity-50">
              {markPaidMutation.isPending && <Loader2 className="w-4 h-4 animate-spin" />}
              Confirm Payment Executed
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
