import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Plus } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { IncidentSeverity, IncidentStatus } from "@/api/supervisor-kpi/types";
import { INCIDENT_PENALTY } from "@/api/supervisor-kpi/kpi";
import { incidentStats } from "@/api/supervisor-kpi/client";
import { useWorkforce } from "./store";
import { Empty, Field, INCIDENT_STATUS, IncidentStatusPill, Panel, SEVERITY, SeverityPill, SiteBadge, StatTile, areaCls, btnGhost, btnPrimary, cap, fmtDateTime, inputCls, lower, useTerms, selectCls } from "./ui";

const SEVERITIES = Object.keys(SEVERITY) as IncidentSeverity[];

/** Everything that went wrong or nearly did, in one place, with an owner and a way to close it. */
const Incidents: React.FC = () => {
  const w = useWorkforce();
  const T = useTerms();
  const [params, setParams] = useSearchParams();
  const [logging, setLogging] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const statsQuery = useQuery({
    queryKey: ["workforce-supervisor", "incident-stats", w.period],
    queryFn: () => incidentStats(w.period),
  });
  const stats = statsQuery.data;

  const status = params.get("status") ?? "all";
  const severity = params.get("severity") ?? "all";
  const type = params.get("type") ?? "all";
  const setParam = (k: string, v: string) => {
    const n = new URLSearchParams(params);
    if (v === "all") n.delete(k); else n.set(k, v);
    setParams(n, { replace: true });
  };

  const rows = useMemo(
    () =>
      w.incidents
        .filter((i) => (status === "all" || i.status === status) && (severity === "all" || i.severity === severity) && (type === "all" || i.type === type))
        .sort((a, b) => b.reportedAt.localeCompare(a.reportedAt)),
    [w.incidents, status, severity, type],
  );

  const open = w.incidents.filter((i) => i.status !== "closed");
  const serious = open.filter((i) => i.severity === "high" || i.severity === "critical");
  const thisMonth = w.incidents.filter((i) => i.reportedAt.slice(0, 7) === w.period).length;
  const selected = w.incidents.find((i) => i.id === openId);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile label="Still open" value={stats?.open ?? open.length} tone={(stats?.open ?? open.length) ? "warn" : "good"} hint="Open or being looked at" to="?status=open" />
        <StatTile label="Serious and open" value={stats?.criticalOpen ?? serious.length} tone={(stats?.criticalOpen ?? serious.length) ? "bad" : "good"} hint="Critical incidents" />
        <StatTile label="Logged this month" value={stats?.total ?? thisMonth} hint="Counts toward the scorecard when enabled" />
        <StatTile label="Closed" value={stats?.closed ?? w.incidents.filter((i) => i.status === "closed").length} hint="With a recorded outcome" />
      </div>

      <Panel bodyClassName="p-3">
        <div className="flex flex-wrap items-center gap-2">
          <select className={selectCls} value={status} onChange={(e) => setParam("status", e.target.value)}>
            <option value="all">Any status</option>
            {(Object.keys(INCIDENT_STATUS) as IncidentStatus[]).map((k) => <option key={k} value={k}>{INCIDENT_STATUS[k].label}</option>)}
          </select>
          <select className={selectCls} value={severity} onChange={(e) => setParam("severity", e.target.value)}>
            <option value="all">Any severity</option>
            {SEVERITIES.map((k) => <option key={k} value={k}>{SEVERITY[k].label}</option>)}
          </select>
          <select className={selectCls} value={type} onChange={(e) => setParam("type", e.target.value)}>
            <option value="all">Any type</option>
            {w.config.incidentTypes.map((k) => <option key={k}>{k}</option>)}
          </select>
          <span className="flex-1" />
          <button className={btnPrimary} onClick={() => setLogging(true)}><Plus className="h-4 w-4" /> Log incident</button>
        </div>
      </Panel>

      <Panel bodyClassName="p-0">
        {w.incidents.length === 0 ? (
          <Empty title="No incidents logged" message={`${cap(T.supervisors)} log them from the mobile app. You can also log one here on their behalf.`} action={{ label: "Log incident", onClick: () => setLogging(true) }} />
        ) : rows.length === 0 ? (
          <Empty title="Nothing matches these filters" />
        ) : (
          <ul className="divide-y divide-gray-50">
            {rows.map((i) => {
              const loc = w.locations.find((l) => l.id === i.locationId);
              const sup = w.supervisors.find((s) => s.id === i.supervisorId);
              return (
                <li key={i.id}>
                  <button className="flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left hover:bg-blue-50/40" onClick={() => setOpenId(i.id)}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-gray-900">{i.title}</span>
                      <span className="block truncate text-xs text-gray-500">{i.code} · {i.type} · {loc?.name ?? "—"} · {sup?.name ?? "—"} · {fmtDateTime(i.reportedAt)}</span>
                    </span>
                    <span className="flex items-center gap-2"><SeverityPill severity={i.severity} /><IncidentStatusPill status={i.status} /></span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <LogSheet open={logging} onClose={() => setLogging(false)} onLogged={(id) => setOpenId(id)} />
      <DetailSheet incidentId={selected?.id ?? null} onClose={() => setOpenId(null)} />
    </div>
  );
};

const LogSheet: React.FC<{ open: boolean; onClose: () => void; onLogged: (id: string) => void }> = ({ open, onClose, onLogged }) => {
  const w = useWorkforce();
  const T = useTerms();
  const [sup, setSup] = useState("");
  const [loc, setLoc] = useState("");
  const [type, setType] = useState("");
  const [severity, setSeverity] = useState<IncidentSeverity>("low");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const active = w.supervisors.filter((s) => s.status === "active");
  const valid = !!sup && !!loc && !!type && !!title.trim();

  const reset = () => { setSup(""); setLoc(""); setType(""); setSeverity("low"); setTitle(""); setDescription(""); };
  const submit = async () => {
    try {
      const i = await w.addIncident({ supervisorId: sup, locationId: loc, type, severity, title: title.trim(), description: description.trim() });
      toast.success(`${i.code} logged`);
      reset(); onClose(); onLogged(i.id);
    } catch (error: any) {
      toast.error(error?.response?.data?.message ?? "Could not log the incident");
    }
  };

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Log an incident</SheetTitle>
          <SheetDescription>Normally logged by the {lower(T.supervisor)} from the mobile app. It is marked as logged by admin.</SheetDescription>
        </SheetHeader>
        <div className="mt-5 space-y-4">
          <Field label={cap(T.supervisor)} required>
            <select className={inputCls} value={sup} onChange={(e) => { setSup(e.target.value); const s = w.supervisors.find((x) => x.id === e.target.value); setLoc(s?.locationIds[0] ?? ""); }}>
              <option value="">Select…</option>
              {active.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          <Field label={cap(T.location)} required>
            <select className={inputCls} value={loc} onChange={(e) => setLoc(e.target.value)}>
              <option value="">Select…</option>
              {w.locations.filter((l) => l.status === "active").map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </Field>
          <Field label="What kind of incident?" required>
            <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
              <option value="">Select…</option>
              {w.config.incidentTypes.map((k) => <option key={k}>{k}</option>)}
            </select>
          </Field>
          <div role="group" aria-labelledby="inc-sev" className="space-y-1">
            <span id="inc-sev" className="text-xs font-medium text-gray-700">How serious is it?</span>
            <div className="flex gap-2">
              {SEVERITIES.map((k) => (
                <button key={k} type="button" aria-pressed={severity === k} onClick={() => setSeverity(k)} className={`h-9 flex-1 rounded-lg border text-sm font-medium ${severity === k ? "border-[#1658E5] bg-blue-50 text-[#1658E5]" : "border-gray-200 text-gray-600 hover:bg-gray-50"}`}>{SEVERITY[k].label}</button>
              ))}
            </div>
            <span className="block text-[11px] text-gray-400">On the scorecard a {severity} incident takes {INCIDENT_PENALTY[severity]} points off Incident control.</span>
          </div>
          <Field label="Short title" required><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Pallet crushed at offload" /></Field>
          <Field label="What happened?"><textarea rows={3} className={areaCls} value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={!valid} onClick={submit}>Log incident</button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

const DetailSheet: React.FC<{ incidentId: string | null; onClose: () => void }> = ({ incidentId, onClose }) => {
  const w = useWorkforce();
  const T = useTerms();
  const inc = w.incidents.find((i) => i.id === incidentId);
  const [outcome, setOutcome] = useState("");
  if (!inc) return <Sheet open={false}><SheetContent /></Sheet>;
  const loc = w.locations.find((l) => l.id === inc.locationId);
  const sup = w.supervisors.find((s) => s.id === inc.supervisorId);

  return (
    <Sheet open={!!incidentId} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2 pr-6">
            <span className="text-xs text-gray-400">{inc.code}</span>
            <SeverityPill severity={inc.severity} />
            <IncidentStatusPill status={inc.status} />
          </div>
          <SheetTitle>{inc.title}</SheetTitle>
          <SheetDescription>{inc.type}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4 text-sm">
          <p className="whitespace-pre-wrap text-gray-700">{inc.description || "No description."}</p>
          <dl className="grid grid-cols-2 gap-3 rounded-xl bg-gray-50 p-3 text-xs">
            <div><dt className="text-gray-500">{cap(T.location)}</dt><dd className="font-medium text-gray-800">{loc?.name ?? "—"}</dd></div>
            <div><dt className="text-gray-500">Reported by</dt><dd className="font-medium text-gray-800">{inc.reportedBy}</dd></div>
            <div><dt className="text-gray-500">When</dt><dd className="font-medium text-gray-800">{fmtDateTime(inc.reportedAt)}</dd></div>
            <div><dt className="text-gray-500">Where from</dt><dd><SiteBadge site={inc.site} /></dd></div>
            <div className="col-span-2">
              <dt className="mb-1 text-gray-500">Owner of the follow-up</dt>
              <dd>
                <select className={inputCls} value={inc.ownerId ?? ""} onChange={(e) => w.updateIncident(inc.id, { ownerId: e.target.value || undefined })}>
                  <option value="">Nobody yet</option>
                  {w.supervisors.filter((s) => s.status === "active").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </dd>
            </div>
          </dl>
          <p className="text-xs text-gray-500">Counts against {sup?.name ?? `the ${lower(T.supervisor)}`}’s Incident control score for {inc.reportedAt.slice(0, 7)} while the metric is switched on in the scorecard.</p>

          {inc.status === "closed" ? (
            <div className="space-y-2">
              <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Closed {fmtDateTime(inc.closedAt)}. {inc.resolution}</p>
              <button className={btnGhost} onClick={() => w.setIncidentStatus(inc.id, "open")}>Reopen</button>
            </div>
          ) : (
            <div className="space-y-3 border-t border-gray-100 pt-3">
              {inc.status === "open" && <button className={btnGhost} onClick={() => w.setIncidentStatus(inc.id, "investigating")}>Start looking into it</button>}
              <Field label="What was done to close it?" hint="Required to close. Say what changed so it does not happen again.">
                <textarea rows={2} className={areaCls} value={outcome} onChange={(e) => setOutcome(e.target.value)} />
              </Field>
              <button className={btnPrimary} disabled={!outcome.trim()} onClick={() => { w.setIncidentStatus(inc.id, "closed", outcome.trim()); setOutcome(""); toast.success(`${inc.code} closed`); }}>Close incident</button>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default Incidents;
