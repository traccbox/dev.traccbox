import React from "react";

const TONES: Record<string, string> = {
  verified: "bg-emerald-50 text-emerald-700 border-emerald-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  approved: "bg-blue-50 text-blue-700 border-blue-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
  flagged: "bg-amber-50 text-amber-700 border-amber-200",
  unverified: "bg-amber-50 text-amber-700 border-amber-200",
  unable_to_verify: "bg-amber-50 text-amber-700 border-amber-200",
  pending: "bg-amber-50 text-amber-700 border-amber-200",
};

/** Colours a server status; unknown or missing values stay neutral. */
export default function StatusBadge({ status }: { status?: string }) {
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border whitespace-nowrap ${TONES[status || ""] || "bg-slate-100 text-slate-600 border-slate-200"}`}>
      {status ? status.replace(/_/g, " ") : "—"}
    </span>
  );
}
