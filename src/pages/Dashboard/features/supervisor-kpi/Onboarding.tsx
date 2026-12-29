import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Check } from "lucide-react";
import { listIndustries } from "@/api/supervisor-kpi/client";
import { isNameTaken } from "@/api/supervisor-kpi/workspaces";
import type { IndustryKey } from "@/api/supervisor-kpi/types";
import { useWorkforce } from "./store";
import { BASE, Field, btnPrimary, inputCls } from "./ui";

export const CURRENCIES = [
  ["NGN", "Nigerian Naira"], ["USD", "US Dollar"], ["GBP", "British Pound"], ["EUR", "Euro"],
  ["GHS", "Ghanaian Cedi"], ["KES", "Kenyan Shilling"], ["ZAR", "South African Rand"],
  ["XOF", "West African CFA"], ["INR", "Indian Rupee"], ["AED", "UAE Dirham"], ["CAD", "Canadian Dollar"],
] as const;

/** First-time setup, or ("add") creating a further, completely separate workspace. */
const Onboarding: React.FC = () => {
  const { createWorkspace, workspaces } = useWorkforce();
  const nav = useNavigate();
  const [industry, setIndustry] = useState<IndustryKey>("construction");
  const [typedName, setTypedName] = useState<string | null>(null);
  const industryQuery = useQuery({ queryKey: ["workforce-supervisor", "industries"], queryFn: listIndustries });
  const industries = industryQuery.data ?? [];
  const preset = industries.find((p: any) => p.key === industry);

  // Suggest the industry name, numbered if it is already used.
  let suggested = preset?.key === "custom" ? "My business" : preset?.label ?? "My business";
  for (let n = 2; isNameTaken(suggested, workspaces); n++) suggested = `${preset?.label ?? "My business"} ${n}`;
  const name = typedName ?? suggested;
  const nameError = !name.trim() ? "Give this workspace a name" : isNameTaken(name, workspaces) ? "You already have a workspace with this name" : "";

  const create = async () => {
    try {
      await createWorkspace({ name, industry, currency: preset?.config?.currency?.code ?? "NGN", withSample: false });
      nav(BASE, { replace: true });
      toast.success(`${name.trim()} created`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? "Could not create the workspace");
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gray-900">Set up Workforce & Supervisor</h1>
        <p className="mx-auto mt-2 max-w-xl text-sm text-gray-500">
          Pick the closest match for your business. We pre-fill wording, units, the daily report form, the KPI scorecard and pay rules. You can change every part later in Setup.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {industries.map((p: any) => {
          const on = p.key === industry;
          return (
            <button
              key={p.key}
              onClick={() => setIndustry(p.key)}
              className={`relative rounded-2xl border p-4 text-left transition-all ${on ? "border-[#1658E5] bg-blue-50/50 ring-2 ring-blue-100" : "border-gray-200 bg-white hover:border-gray-300"}`}
            >
              {on && <Check className="absolute right-3 top-3 h-4 w-4 text-[#1658E5]" />}
              <div className="text-sm font-semibold text-gray-900">{p.label}</div>
              <p className="mt-1 text-xs text-gray-500">{p.description}</p>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-gray-900">What you’ll get</h2>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-4">
          {[
            ["Your words", `${preset?.config.terms.supervisors ?? "Supervisors"} manage ${(preset?.config.terms.workers ?? "workers").toLowerCase()} across ${(preset?.config.terms.locations ?? "locations").toLowerCase()}`],
            ["Units", (preset?.config.units ?? []).slice(0, 4).join(", ")],
            ["Task types", (preset?.templates ?? []).map((x: any) => x.name).join(", ")],
            ["Daily report", `${preset?.config.report.fields.length ?? 0} questions + attendance`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-medium text-gray-500">{k}</dt>
              <dd className="mt-0.5 text-gray-800">{v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-5">
          <Field label="Workspace name" required>
            <input className={`${inputCls} ${nameError ? "border-red-300" : ""}`} value={name} onChange={(e) => setTypedName(e.target.value)} />
            {nameError && <span className="block text-[11px] text-red-600">{nameError}</span>}
          </Field>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        {industryQuery.isError && <p className="text-sm text-red-600">Could not load industry options from the Workforce API. Try again before creating the workspace.</p>}
        <button className={btnPrimary} disabled={!!nameError || industryQuery.isLoading || industryQuery.isError || !preset} onClick={create}>
          Create workspace
        </button>
      </div>
    </div>
  );
};

export default Onboarding;
