import api from "@/api/AxiosInstance";
import type { Workspace, WorkspaceConfig } from "./types";

const root = "/workforce";
const unwrap = <T>(value: any): T => (value?.data?.data ?? value?.data?.result ?? value?.data ?? value) as T;
const rows = <T>(value: any): T[] => {
  const body = unwrap<any>(value);
  return Array.isArray(body) ? body : body?.items ?? body?.data ?? body?.results ?? [];
};
const camel = (value: any): any => {
  if (Array.isArray(value)) return value.map(camel);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase()), camel(item)]));
};
const snake = (value: any): any => {
  if (Array.isArray(value)) return value.map(snake);
  if (!value || typeof value !== "object" || value instanceof Date || (typeof File !== "undefined" && value instanceof File)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`), snake(item)]));
};
const domain = <T>(value: any): T => camel(value) as T;
const idem = () => ({ "Idempotency-Key": crypto.randomUUID() });
const path = (id: string) => `${root}/workspaces/${encodeURIComponent(id)}`;

export async function listIndustries() { return rows<any>((await api.get(`${root}/industries`)).data).map(domain<any>); }
export async function listWorkspaces() { return rows<any>((await api.get(`${root}/workspaces`)).data).map(domain<any>); }
export async function createWorkspace(input: { name: string; industry: string; currency?: string }) { return domain<any>(unwrap(await api.post(`${root}/workspaces`, { name: input.name, industry: input.industry }))); }
export async function renameWorkspace(id: string, name: string) { return domain<any>(unwrap(await api.patch(`${path(id)}`, snake({ name })))); }
export async function activateWorkspace(id: string) { return unwrap<any>(await api.post(`${path(id)}/activate`)); }
export async function deleteWorkspace(id: string) { await api.delete(path(id)); }
export async function getConfig(id: string) { return domain<WorkspaceConfig>(unwrap(await api.get(`${path(id)}/config`))); }
export async function patchConfig(id: string, patch: Partial<WorkspaceConfig>) { return domain<WorkspaceConfig>(unwrap(await api.patch(`${path(id)}/config`, snake(patch)))); }
export async function putConfig(id: string, config: WorkspaceConfig) { return domain<WorkspaceConfig>(unwrap(await api.put(`${path(id)}/config`, snake(config)))); }
export async function getTemplates(id: string) { return rows<any>((await api.get(`${path(id)}/templates`)).data).map(domain<any>); }
export async function saveTemplate(ws: string, input: any) { const payload = snake(input); if (input.id) return domain<any>(unwrap(await api.put(`${path(ws)}/templates/${encodeURIComponent(input.id)}`, payload))); return domain<any>(unwrap(await api.post(`${path(ws)}/templates`, payload))); }
export async function deleteTemplate(ws: string, id: string) { await api.delete(`${path(ws)}/templates/${encodeURIComponent(id)}`); }
export async function getLocations(id: string) { return rows<any>((await api.get(`${path(id)}/locations`)).data).map(domain<any>); }
export async function linkLocations(ws: string, ids: string[]) { return unwrap<any>(await api.post(`${path(ws)}/locations`, { work_area_ids: ids })); }
export async function unlinkLocation(ws: string, id: string) { await api.delete(`${path(ws)}/locations/${encodeURIComponent(id)}`); }

export async function getOverview(period: string) { return domain<any>(unwrap(await api.get(`${root}/overview`, { params: { period } }))); }
export async function getSupervisorStats() { return domain<any>(unwrap(await api.get(`${root}/supervisors/stats`))); }
export async function getSupervisors(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/supervisors`, { params })).data).map(domain<any>); }
export async function availableStaff(search?: string) { return rows<any>((await api.get(`${root}/supervisors/available-staff`, { params: { search } })).data).map(domain<any>); }
export async function getSupervisor(id: string) { return domain<any>(unwrap(await api.get(`${root}/supervisors/${encodeURIComponent(id)}`))); }
export async function addSupervisor(body: any) { return domain<any>(unwrap(await api.post(`${root}/supervisors`, snake(body)))); }
export async function updateSupervisor(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/supervisors/${encodeURIComponent(id)}`, snake(body)))); }
export async function inviteSupervisor(id: string) { return unwrap<any>(await api.post(`${root}/supervisors/${encodeURIComponent(id)}/invite`)); }
export async function assignTeam(id: string, staffIds: string[]) { return domain<any>(unwrap(await api.post(`${root}/supervisors/${encodeURIComponent(id)}/team`, { staff_ids: staffIds }))); }
export async function removeTeamMember(id: string, staffId: string) { await api.delete(`${root}/supervisors/${encodeURIComponent(id)}/team/${encodeURIComponent(staffId)}`); }
export async function getWorkers(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/workers`, { params: { limit: 100, ...params } })).data).map(domain<any>); }
export async function getWorker(id: string) { return domain<any>(unwrap(await api.get(`${root}/workers/${encodeURIComponent(id)}`))); }
export async function updateWorker(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/workers/${encodeURIComponent(id)}`, snake(body)))); }
export async function workerPerformance(id: string, period: string) { return domain<any>(unwrap(await api.get(`${root}/workers/${encodeURIComponent(id)}/performance`, { params: { period } }))); }

export async function getAttendance(date: string) { return rows<any>((await api.get(`${root}/attendance`, { params: { date } })).data).map(domain<any>); }
export async function getAttendanceRange(params: Record<string, unknown>) { return domain<any>(unwrap(await api.get(`${root}/attendance/range`, { params }))); }
export async function manualAttendance(body: any) { return domain<any>(unwrap(await api.post(`${root}/attendance/manual`, snake(body), { headers: idem() }))); }

export async function getTaskStats(period: string) { return domain<any>(unwrap(await api.get(`${root}/tasks/stats`, { params: { period } }))); }
export async function getTasks(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/tasks`, { params: { limit: 100, ...params } })).data).map(domain<any>); }
export async function getTask(id: string) { return domain<any>(unwrap(await api.get(`${root}/tasks/${encodeURIComponent(id)}`))); }
export async function createTask(body: any) { return domain<any>(unwrap(await api.post(`${root}/tasks`, snake(body), { headers: idem() }))); }
export async function editTask(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/tasks/${encodeURIComponent(id)}`, snake(body)))); }
export async function taskStatus(id: string, status: string, reason?: string) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/status`, { status, reason }))); }
export async function startTask(id: string) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/start`, {}, { headers: idem() }))); }
export async function logTaskProgress(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/progress`, snake(body), { headers: idem() }))); }
export async function toggleTaskChecklist(id: string, itemId: string) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/checklist/${encodeURIComponent(itemId)}/toggle`, {}, { headers: idem() }))); }
export async function submitTask(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/submit`, snake(body), { headers: idem() }))); }
export async function reviewTask(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/review`, snake(body)))); }
export async function inspectTask(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/tasks/${encodeURIComponent(id)}/inspection`, snake(body)))); }
export async function deleteTask(id: string) { await api.delete(`${root}/tasks/${encodeURIComponent(id)}`); }

export async function getRoutines(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/routines`, { params: { limit: 100, ...params } })).data).map(domain<any>); }
export async function createRoutine(body: any) { return domain<any>(unwrap(await api.post(`${root}/routines`, snake(body)))); }
export async function editRoutine(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/routines/${encodeURIComponent(id)}`, snake(body)))); }
export async function deleteRoutine(id: string) { await api.delete(`${root}/routines/${encodeURIComponent(id)}`); }
export async function generateRoutines(date: string) { return unwrap<any>(await api.post(`${root}/routines/generate`, undefined, { params: { date } })); }

export async function getReports(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/reports`, { params: { limit: 100, ...params } })).data).map(domain<any>); }
export async function getReport(id: string) { return domain<any>(unwrap(await api.get(`${root}/reports/${encodeURIComponent(id)}`))); }
export async function createReport(body: any) { return domain<any>(unwrap(await api.post(`${root}/reports`, snake(body), { headers: idem() }))); }
export async function reviewReport(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/reports/${encodeURIComponent(id)}/review`, snake(body)))); }

export async function incidentStats(period: string) { return domain<any>(unwrap(await api.get(`${root}/incidents/stats`, { params: { period } }))); }
export async function getIncidents(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/incidents`, { params: { limit: 100, ...params } })).data).map(domain<any>); }
export async function getIncident(id: string) { return domain<any>(unwrap(await api.get(`${root}/incidents/${encodeURIComponent(id)}`))); }
export async function createIncident(body: any) { return domain<any>(unwrap(await api.post(`${root}/incidents`, snake(body), { headers: idem() }))); }
export async function editIncident(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/incidents/${encodeURIComponent(id)}`, snake(body)))); }
export async function incidentUpdate(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/incidents/${encodeURIComponent(id)}/updates`, snake(body), { headers: idem() }))); }
export async function closeIncident(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/incidents/${encodeURIComponent(id)}/close`, snake(body), { headers: idem() }))); }

export async function getKpi(params: Record<string, unknown>) { return domain<any>(unwrap(await api.get(`${root}/kpi`, { params }))); }
export async function getTeamKpi(period: string) { return rows<any>((await api.get(`${root}/kpi/team`, { params: { period } })).data).map(domain<any>); }
export async function getKpiHistory(params: Record<string, unknown>) { return rows<any>((await api.get(`${root}/kpi/history`, { params })).data).map(domain<any>); }
export async function saveManualScore(body: any) { return domain<any>(unwrap(await api.put(`${root}/kpi/manual-scores`, snake(body)))); }

export async function getPayroll(period: string) { return domain<any>(unwrap(await api.get(`${root}/payroll`, { params: { period, limit: 100 } }))); }
export async function generatePayroll(period: string) { return unwrap<any>(await api.post(`${root}/payroll/generate`, { period })); }
export async function getPayrollRecord(id: string) { return domain<any>(unwrap(await api.get(`${root}/payroll/${encodeURIComponent(id)}`))); }
export async function recalculatePayroll(id: string) { return domain<any>(unwrap(await api.post(`${root}/payroll/${encodeURIComponent(id)}/recalculate`))); }
export async function editPayroll(id: string, body: any) { return domain<any>(unwrap(await api.patch(`${root}/payroll/${encodeURIComponent(id)}`, snake(body)))); }
export async function addPayrollItem(id: string, body: any) { return domain<any>(unwrap(await api.post(`${root}/payroll/${encodeURIComponent(id)}/items`, snake(body)))); }
export async function removePayrollItem(id: string, itemId: string) { return domain<any>(unwrap(await api.delete(`${root}/payroll/${encodeURIComponent(id)}/items/${encodeURIComponent(itemId)}`))); }
export async function approvePayroll(ids: string[]) { return unwrap<any>(await api.post(`${root}/payroll/approve`, { ids })); }
export async function reopenPayroll(id: string, reason: string) { return domain<any>(unwrap(await api.post(`${root}/payroll/${encodeURIComponent(id)}/reopen`, { reason }))); }
export async function markPayrollPaid(id: string, reference: string) { return domain<any>(unwrap(await api.post(`${root}/payroll/${encodeURIComponent(id)}/paid`, { reference }))); }
export async function getPayslip(id: string, pdf = false) { return api.get(`${root}/payroll/${encodeURIComponent(id)}/payslip`, { headers: pdf ? { Accept: "application/pdf" } : undefined, responseType: pdf ? "blob" : "json" }); }

export async function uploadWorkforcePhoto(file: File) { const form = new FormData(); form.append("file", file); return domain<any>(unwrap(await api.post(`${root}/uploads`, form, { headers: { ...idem(), "Content-Type": "multipart/form-data" } }))); }
export async function listAudit(params: Record<string, unknown> = {}) { return rows<any>((await api.get(`${root}/audit`, { params })).data).map(domain<any>); }

export async function loadWorkspace(id: string, summary: any, period = new Date().toISOString().slice(0, 7)): Promise<Workspace> {
  const [config, templates, locations, supervisors, workers, tasks, schedules, reports, incidents, payroll] = await Promise.all([
    getConfig(id), getTemplates(id), getLocations(id), getSupervisors({ limit: 100 }), getWorkers(), getTasks(), getRoutines({ limit: 100 }), getReports({ limit: 100 }), getIncidents({ limit: 100 }), getPayroll(period),
  ]);
  const w = domain<any>(summary);
  const payrollRows = Array.isArray(payroll) ? payroll : payroll?.data ?? [];
  return { ...w, config, templates, locations, supervisors, workers, tasks, schedules, reports, incidents, manualScores: [], payroll: payrollRows, createdAt: w.createdAt || new Date().toISOString() } as Workspace;
}
