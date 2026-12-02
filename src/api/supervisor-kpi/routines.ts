import { ymd } from "./dates";
import { uid } from "./presets";
import type { OperationalTask, RoutineSchedule, TaskTemplate } from "./types";

const atHour = (day: string, hour: number): string => {
  const d = new Date(`${day}T00:00:00`);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

/** Routines that should have a task today but don't yet. */
export function routinesDue(schedules: RoutineSchedule[], tasks: OperationalTask[], date: Date): RoutineSchedule[] {
  const day = ymd(date);
  return schedules.filter(
    (s) => s.active && s.days.includes(date.getDay()) && !tasks.some((t) => t.scheduleId === s.id && t.occurrenceDate === day),
  );
}

/** The task a routine creates for one day. `n` is the next free task number. */
export function taskFromRoutine(s: RoutineSchedule, date: Date, n: number, templates: TaskTemplate[]): OperationalTask {
  const day = ymd(date);
  const tpl = templates.find((t) => t.id === s.templateId);
  return {
    id: uid("tsk"), code: `TSK-${n}`, title: `${s.title} — ${date.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}`,
    description: `${s.title}, scheduled routine.`, templateId: s.templateId, locationId: s.locationId, supervisorId: s.supervisorId,
    workerIds: s.workerIds, unit: s.unit, targetQuantity: s.target,
    submittedOutput: 0, reviewedOutput: 0, approvedOutput: 0, status: "assigned", priority: "normal",
    requiresReview: tpl?.requiresReview ?? false, requiresEvidence: tpl?.requiresEvidence ?? false,
    startsAt: atHour(day, s.startHour), dueAt: atHour(day, s.dueHour),
    checklist: (tpl?.checklist ?? []).map((label) => ({ id: uid("chk"), label, done: false })),
    progress: [], reworkCount: 0, createdAt: new Date().toISOString(), createdBy: "Routine",
    scheduleId: s.id, occurrenceDate: day,
  };
}
