import React, { useState } from "react";
import { toast } from "sonner";
import { Plus, Repeat } from "lucide-react";
import { routinesDue } from "@/api/supervisor-kpi/routines";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useWorkforce } from "./store";
import { useConfirm } from "./Confirm";
import { Empty, Field, Panel, Pill, WEEKDAY_NAMES, btnDanger, btnGhost, btnPrimary, cap, inputCls, lower, useTerms } from "./ui";

const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** Repeating jobs: patrols, rounds, opening and closing checks. One task is created for each chosen day. */
const Routines: React.FC = () => {
  const w = useWorkforce();
  const T = useTerms();
  const confirm = useConfirm();
  const [creating, setCreating] = useState(false);
  const due = routinesDue(w.schedules, w.tasks, new Date());

  return (
    <div className="space-y-4">
      <Panel
        title="Routines"
        subtitle={`Work that repeats. Each routine creates a ${lower(T.task)} on its days, with the same checklist and team.`}
        actions={
          <>
            <button className={btnGhost} disabled={due.length === 0} onClick={() => { const n = w.generateRoutines(); toast.success(`${n} ${lower(n === 1 ? T.task : T.tasks)} created for today`); }}>
              <Repeat className="h-4 w-4" /> {due.length ? `Create today’s ${lower(T.tasks)} (${due.length})` : "Today is up to date"}
            </button>
            <button className={btnPrimary} onClick={() => setCreating(true)}><Plus className="h-4 w-4" /> New routine</button>
          </>
        }
        bodyClassName="p-0"
      >
        {w.schedules.length === 0 ? (
          <Empty title="No routines yet" message={`Set one up for anything that happens on a schedule, such as a night patrol or an opening check, instead of assigning the same ${lower(T.task)} every day.`} action={{ label: "New routine", onClick: () => setCreating(true) }} />
        ) : (
          <ul className="divide-y divide-gray-50">
            {w.schedules.map((r) => {
              const sup = w.supervisors.find((s) => s.id === r.supervisorId);
              const loc = w.locations.find((l) => l.id === r.locationId);
              const made = w.tasks.filter((t) => t.scheduleId === r.id).length;
              return (
                <li key={r.id} className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 ${r.active ? "" : "opacity-60"}`}>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-gray-900">{r.title}{!r.active && <Pill>Paused</Pill>}</div>
                    <div className="mt-0.5 text-xs text-gray-500">{sup?.name ?? "—"} · {loc?.name ?? "—"} · {hourLabel(r.startHour)}–{hourLabel(r.dueHour)} · {r.target} {r.unit} · {made} created so far</div>
                    <div className="mt-1.5 flex gap-1">
                      {WEEKDAY_NAMES.map((d, i) => (
                        <span key={d} className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${r.days.includes(i) ? "bg-blue-50 text-[#1658E5]" : "bg-gray-50 text-gray-300"}`}>{d}</span>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button className={btnGhost} onClick={() => w.updateRoutine(r.id, { active: !r.active })}>{r.active ? "Pause" : "Resume"}</button>
                    <button className={btnDanger} onClick={async () => (await confirm({ title: `Delete “${r.title}”?`, message: `Tasks it already created stay as they are.`, confirmLabel: "Delete routine", tone: "danger" })) && w.removeRoutine(r.id)}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <p className="text-xs text-gray-500">In the live system these tasks are created automatically each morning. Here you create them with the button so you can see the result.</p>
      <RoutineSheet open={creating} onClose={() => setCreating(false)} />
    </div>
  );
};

const RoutineSheet: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const w = useWorkforce();
  const T = useTerms();
  const [title, setTitle] = useState("");
  const [tpl, setTpl] = useState("");
  const [sup, setSup] = useState("");
  const [loc, setLoc] = useState("");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState(8);
  const [dueH, setDueH] = useState(17);
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");

  const template = w.templates.find((t) => t.id === tpl);
  const valid = !!title.trim() && !!sup && !!loc && days.length > 0 && Number(target) > 0 && !!(unit || template?.unit) && dueH > start;

  const submit = () => {
    w.addRoutine({
      title: title.trim(), templateId: tpl || undefined, supervisorId: sup, locationId: loc,
      workerIds: w.workers.filter((x) => x.supervisorId === sup && x.status === "active").slice(0, 3).map((x) => x.id),
      days, startHour: start, dueHour: dueH, target: Number(target), unit: unit || template?.unit || "units",
    });
    toast.success("Routine saved");
    setTitle(""); setTpl(""); setSup(""); setLoc(""); setTarget(""); setUnit("");
    onClose();
  };
  const hours = Array.from({ length: 24 }, (_, i) => i);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>New routine</SheetTitle>
          <SheetDescription>It creates a {lower(T.task)} for the {lower(T.supervisor)} on each chosen day.</SheetDescription>
        </SheetHeader>
        <div className="mt-5 space-y-4">
          <Field label="Name" required><input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Night perimeter patrol" /></Field>
          <Field label={`${cap(T.task)} type`} hint="Brings in the unit, checklist and review rules.">
            <select className={inputCls} value={tpl} onChange={(e) => { setTpl(e.target.value); const t = w.templates.find((x) => x.id === e.target.value); if (t?.defaultTarget) setTarget(String(t.defaultTarget)); if (t) setUnit(t.unit); }}>
              <option value="">None</option>
              {w.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={cap(T.supervisor)} required>
              <select className={inputCls} value={sup} onChange={(e) => { setSup(e.target.value); setLoc(w.supervisors.find((s) => s.id === e.target.value)?.locationIds[0] ?? ""); }}>
                <option value="">Select…</option>
                {w.supervisors.filter((s) => s.status === "active").map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label={cap(T.location)} required>
              <select className={inputCls} value={loc} onChange={(e) => setLoc(e.target.value)}>
                <option value="">Select…</option>
                {w.locations.filter((l) => l.status === "active").map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Repeats on">
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAY_NAMES.map((d, i) => (
                <button key={d} type="button" onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i].sort())} className={`h-9 w-12 rounded-lg border text-sm font-medium ${days.includes(i) ? "border-[#1658E5] bg-blue-50 text-[#1658E5]" : "border-gray-200 text-gray-500 hover:bg-gray-50"}`}>{d}</button>
              ))}
            </div>
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Starts"><select className={inputCls} value={start} onChange={(e) => setStart(Number(e.target.value))}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></Field>
            <Field label="Due by"><select className={inputCls} value={dueH} onChange={(e) => setDueH(Number(e.target.value))}>{hours.map((h) => <option key={h} value={h}>{hourLabel(h)}</option>)}</select></Field>
          </div>
          {dueH <= start && <p className="text-xs text-red-600">Due time must be after the start time.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Target each day" required><input type="number" min={1} className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)} /></Field>
            <Field label="Unit" required><input list="wf-rtn-units" className={inputCls} value={unit || template?.unit || ""} onChange={(e) => setUnit(e.target.value)} /><datalist id="wf-rtn-units">{w.config.units.map((u) => <option key={u} value={u} />)}</datalist></Field>
          </div>
          <p className="text-xs text-gray-500">The first three active team members are added to each task. You can change the team on any task afterwards.</p>
        </div>
        <div className="mt-6 flex justify-end gap-2">
          <button className={btnGhost} onClick={onClose}>Cancel</button>
          <button className={btnPrimary} disabled={!valid} onClick={submit}>Save routine</button>
        </div>
      </SheetContent>
    </Sheet>
  );
};

export default Routines;
