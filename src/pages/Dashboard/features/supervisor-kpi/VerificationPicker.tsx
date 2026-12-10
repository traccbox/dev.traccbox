import React from "react";
import { VERIFICATION } from "@/api/supervisor-kpi/accountability";
import type { VerificationLevel } from "@/api/supervisor-kpi/types";

/** Choose how finished work is checked. */
const VerificationPicker: React.FC<{ value: VerificationLevel; onChange: (v: VerificationLevel) => void }> = ({ value, onChange }) => (
  <div className="space-y-2">
    <div className="flex flex-wrap gap-2">
      {(Object.keys(VERIFICATION) as VerificationLevel[]).map((k) => (
        <button
          key={k}
          type="button"
          aria-pressed={value === k}
          onClick={() => onChange(k)}
          className={`rounded-full border px-3 py-1 text-xs font-medium ${value === k ? "border-[#1658E5] bg-blue-50 text-[#1658E5]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}
        >
          {VERIFICATION[k].label}
        </button>
      ))}
    </div>
    <p className="text-xs text-gray-500">{VERIFICATION[value].description}</p>
  </div>
);

export default VerificationPicker;
