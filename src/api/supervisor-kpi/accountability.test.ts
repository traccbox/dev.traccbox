import assert from "node:assert/strict";
import test from "node:test";
import { approvalBlocker, autoCheck, executorSplit, inspectionReason, creditedTo } from "./accountability";
import { arrivalStatus, displayStatus, manualEntryProblem, summariseDay } from "./attendance";
import { getSupervisorKpi } from "./kpi";
import { buildIndustryConfig, buildSampleData, INDUSTRY_PRESETS } from "./presets";
import { createWorkspace, loadRoot } from "./workspaces";
import type { CompletionRecord, OperationalTask } from "./types";

const rule = { shiftStart: "08:00", graceMinutes: 15 };
const at = (hhmm: string) => new Date(`2026-03-02T${hhmm}:00`).toISOString();
const noon = new Date("2026-03-02T12:00:00");

test("on time, late and absent follow the shift start plus the grace period", () => {
  assert.equal(arrivalStatus(at("07:50"), "2026-03-02", rule, noon), "present");
  assert.equal(arrivalStatus(at("08:15"), "2026-03-02", rule, noon), "present", "exactly at the end of the grace period");
  assert.equal(arrivalStatus(at("08:16"), "2026-03-02", rule, noon), "late");
  assert.equal(arrivalStatus(undefined, "2026-03-02", rule, noon), "absent");
  assert.equal(arrivalStatus(undefined, "2026-03-02", rule, new Date("2026-03-02T08:10:00")), "pending", "still time to arrive");
});

test("someone who has left shows as clocked out, an absent person never does", () => {
  assert.equal(displayStatus({ status: "present", clockOut: at("17:00") }), "clocked_out");
  assert.equal(displayStatus({ status: "late", clockOut: at("17:00") }), "clocked_out");
  assert.equal(displayStatus({ status: "late" }), "late");
  assert.equal(displayStatus({ status: "absent", clockOut: at("17:00") }), "absent");
});

test("the day summary counts people nobody has recorded as not reported", () => {
  const s = summariseDay([
    { workerId: "a", status: "present" }, { workerId: "b", status: "late", source: "manual" },
    { workerId: "c", status: "absent" }, { workerId: "d", status: "present", clockOut: at("17:00") },
  ], 6);
  assert.deepEqual([s.present, s.late, s.absent, s.clockedOut, s.manual, s.notReported], [1, 1, 1, 1, 1, 2]);
});

test("manual attendance needs a reason and evidence", () => {
  assert.ok(manualEntryProblem("", ["p.jpg"]));
  assert.ok(manualEntryProblem("phone broke", []));
  assert.equal(manualEntryProblem("phone broke at the gate", ["p.jpg"]), null);
});

const completion = (o: Partial<CompletionRecord>): CompletionRecord => ({
  mode: "self", executorId: "w1", executorName: "W", executorRole: "worker", submittedById: "w1", submittedByName: "W", submittedAt: "", ...o,
});
const task = (o: Partial<OperationalTask> = {}): OperationalTask => ({
  id: "t1", code: "T", title: "t", description: "d", locationId: "l", supervisorId: "s1", workerIds: ["w1"], unit: "u",
  targetQuantity: 10, submittedOutput: 10, reviewedOutput: 0, approvedOutput: 0, status: "under_review", priority: "normal",
  requiresReview: true, requiresEvidence: true, startsAt: at("08:00"), dueAt: at("17:00"),
  checklist: [{ id: "c", label: "x", done: true }],
  progress: [{ id: "p", increment: 10, cumulative: 10, createdAt: "", recordedBy: "", source: "mobile", note: "", evidence: ["a.jpg"], site: "on_site" }],
  reworkCount: 0, createdAt: "", createdBy: "", ...o,
});

test("the automatic check names what is missing", () => {
  assert.equal(autoCheck(task()).passed, true);
  const bad = autoCheck(task({ progress: [{ ...task().progress[0], site: "off_site", evidence: [] }], checklist: [{ id: "c", label: "x", done: false }], submittedOutput: 5 }));
  assert.equal(bad.passed, false);
  assert.equal(bad.failures.length, 4);
});

test("a supervisor cannot approve a job they did, and nobody approves what they handed in", () => {
  const did = task({ completion: completion({ mode: "supervisor_did", executorId: "s1", executorRole: "supervisor", submittedById: "s1" }) });
  assert.ok(approvalBlocker(did, { id: "s1", name: "S" }, true), "even when the company lets people review their own work");
  assert.equal(approvalBlocker(did, { id: "admin", name: "Admin" }), null);
  const handed = task({ completion: completion({ mode: "on_behalf", submittedById: "s1" }) });
  assert.ok(approvalBlocker(handed, { id: "s1", name: "S" }));
  assert.equal(approvalBlocker(handed, { id: "s1", name: "S" }, true), null);
});

test("supervisor-done tasks are not credited to the team", () => {
  const did = task({ completion: completion({ mode: "supervisor_did", executorId: "s1", executorRole: "supervisor" }) });
  assert.equal(creditedTo("w1", did), false);
  assert.equal(creditedTo("w1", task({ completion: completion({ mode: "on_behalf" }) })), true);
  assert.deepEqual(executorSplit([did, task({ completion: completion({ mode: "on_behalf" }) }), task({ completion: completion({ mode: "self" }) }), task()]), { byWorkers: 2, bySupervisor: 1, onBehalf: 1 });
});

test("physical tasks are always inspected; random picks are steady and follow the percentage", () => {
  assert.equal(inspectionReason({ id: "x", verification: "physical", requiresReview: true }, 0), "physical");
  assert.equal(inspectionReason({ id: "x", verification: "remote", requiresReview: true }, 0), null);
  assert.equal(inspectionReason({ id: "x", verification: "remote", requiresReview: true }, 100), "random");
  const ids = Array.from({ length: 400 }, (_, i) => `tsk_${i}`);
  const picked = ids.filter((id) => inspectionReason({ id, verification: "remote", requiresReview: true }, 10) === "random").length;
  assert.ok(picked > 15 && picked < 70, `about 10% of 400, got ${picked}`);
  assert.equal(inspectionReason({ id: "tsk_7", verification: "remote", requiresReview: true }, 10), inspectionReason({ id: "tsk_7", verification: "remote", requiresReview: true }, 10));
});

test("sample data in every industry carries the accountability trail and clock times", () => {
  for (const p of INDUSTRY_PRESETS) {
    const { config, templates } = buildIndustryConfig(p.key);
    const d = buildSampleData(p.key, config, templates);
    assert.ok(d.tasks.some((t) => t.completion?.mode === "supervisor_did"), p.key);
    assert.ok(d.tasks.some((t) => t.completion?.mode === "on_behalf"), p.key);
    const marks = d.reports.flatMap((r) => r.attendance ?? []);
    assert.ok(marks.some((m) => m.source === "manual" && m.reason && m.evidence?.length), p.key);
    assert.ok(marks.every((m) => m.status === "absent" || !!m.clockIn), p.key);
  }
});

test("the new measures score from sample data and are off by default", () => {
  const { config, templates } = buildIndustryConfig("construction");
  const d = buildSampleData("construction", config, templates);
  const on = config.kpi.map((m) => (["sys_punctuality", "sys_rework_control", "sys_gps_compliance"].includes(m.id) ? { ...m, enabled: true, weight: 10 } : m));
  assert.ok(config.kpi.filter((m) => ["sys_punctuality", "sys_rework_control", "sys_gps_compliance"].includes(m.id)).every((m) => !m.enabled));
  const sup = d.supervisors[0];
  const r = getSupervisorKpi({ supervisorId: sup.id, period: new Date().toISOString().slice(0, 7), tasks: d.tasks, reports: d.reports, manualScores: [], incidents: d.incidents, metrics: on, reportTemplate: config.report });
  const names = ["Punctuality", "Rejected work", "GPS compliance"];
  for (const n of names) assert.ok(r.components.some((c) => c.label === n), n);
});

test("saved workspaces from before this change get safe defaults and the new measures switched off", () => {
  const ws = createWorkspace({ name: "Old", industry: "construction", currency: "NGN", withSample: false });
  const old = JSON.parse(JSON.stringify(ws));
  delete old.config.attendance;
  delete old.config.verification;
  old.config.kpi = old.config.kpi.filter((m: { systemKey?: string }) => !["punctuality", "rework_control", "gps_compliance"].includes(m.systemKey ?? ""));
  const loaded = loadRoot(JSON.stringify({ activeId: ws.id, workspaces: [old] }), null).workspaces[0];
  assert.equal(loaded.config.attendance.graceMinutes, 15);
  assert.equal(loaded.config.verification.randomInspectionPercent, 10);
  const total = loaded.config.kpi.filter((m) => m.enabled).reduce((s, m) => s + m.weight, 0);
  assert.equal(total, 100);
  assert.ok(loaded.config.kpi.some((m) => m.systemKey === "punctuality" && !m.enabled));
});
