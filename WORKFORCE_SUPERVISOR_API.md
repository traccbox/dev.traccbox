# TraccBOX Workforce & Supervisor API

**Audience:** TraccBOX backend team
**Covers:** the *Workforce & Supervisor* dashboard module (web) and the *Supervisor* area of the mobile app
**Base path:** `/api/v1`
**Status of the clients today:** both clients run on sample data. The web dashboard keeps everything in the browser (`localStorage`, key `workforce-supervisor:v4`); the mobile app keeps it in memory. This document is the contract that replaces both. Every endpoint below maps to one action the screens already perform, so the clients can switch over one endpoint at a time.

> **How to read this document.** Section 1 is conventions shared by every endpoint. Section 2 is the data objects. Section 3 lists endpoints that **already exist** and are reused. Sections 4–15 are the **new** endpoints, grouped by feature. Section 17 maps every screen to the endpoints it calls. Section 18 lists the rules the server must enforce (the apps are not trusted for these). Section 19 is open questions and a suggested build order.

---

## 0. What this module does, in plain words

A business (construction, logistics, retail, manufacturing, healthcare, facilities, or a custom one) has **supervisors** who run **locations** (sites, hubs, stores). Each supervisor leads a **team of field workers**.

1. **Setup (admin, web).** The admin picks the industry, which sets the wording ("Site" vs "Store"), the daily-report form, the KPI scorecard, the shift start and grace period, and the pay rules.
2. **Team.** Supervisors add field workers (mobile) and admins add supervisors (web). Standard users with a login are created **only** on the dashboard.
3. **Attendance.** Workers clock in with their phone, or the supervisor scans the QR on their ID card. *Late* and *Absent* are calculated from the shift start plus a grace period, never chosen by a person. A manual entry is the exception and always needs a reason and a photo.
4. **Tasks.** Admins and supervisors create tasks (one-off or repeating routines). Workers/supervisors log progress, tick checklists, and hand in finished work. **Handing in is not approval.** Each task is checked automatically, by a reviewer, or by a site inspection.
5. **Accountability.** Every finished task records who did the work, who handed it in, and who approved it. A supervisor can never approve their own work.
6. **Reports and incidents.** Supervisors file a daily report and log incidents from the field.
7. **KPI and pay.** The server turns tasks, reports, attendance and incidents into a KPI score per supervisor per month, then into a bonus and a monthly payroll record.

---

## 1. Conventions

### 1.1 Authentication and company scope

- Every endpoint requires `Authorization: Bearer <access_token>` over HTTPS.
- Derive the company from the token. **Never trust a client-supplied `company_id`** to authorize or scope data. (The existing endpoints that carry `company_id` in the path must reject any value that is not the caller's company.)
- A **supervisor** may read and write only the records of their own team, locations and tasks. A **manager/admin** with the right permission may act company-wide (Section 1.5).
- The login response must include the caller's `role` (for example `supervisor`) and `staff_id`. The mobile app uses `role` to open the supervisor area; today it reads `user.role` and `user.staff_id`.

### 1.2 JSON, ids, dates and money

- Requests and responses are `application/json` unless a file is involved.
- Field names are `snake_case`.
- Ids are opaque strings. Never expose sequential integers.
- Calendar dates: `YYYY-MM-DD`. Months/periods: `YYYY-MM`. Timestamps: ISO 8601 **UTC** (`2026-12-09T08:14:00Z`).
- Times of day in configuration (`shift_start`) are `HH:MM`, 24-hour, in the **company's time zone** (add `timezone` to company settings, for example `Africa/Lagos`). Lateness is decided in that zone.
- Money is a decimal number in the workspace currency (`currency.code`, ISO 4217, default `NGN`). Never send formatted strings.
- Coordinates: decimal degrees, WGS84, `lat` / `lng`. Distances in metres unless a name says `_km`.

### 1.3 Lists and pagination

```json
{
  "data": [],
  "meta": { "page": 1, "limit": 25, "total": 0, "total_pages": 0 }
}
```

`page` is one-based (default `1`); `limit` default `25`, maximum `100`. Filters are query parameters; `sort` is `field:asc|desc`.

### 1.4 Errors

Same shape as `WORK_AREAS_API.md`:

```json
{
  "success": false,
  "message": "The supervisor did this task, so a manager or admin has to approve it.",
  "code": "APPROVER_NOT_ALLOWED",
  "errors": { "approved_output": ["Must not be more than the output submitted"] }
}
```

`message` is shown to the user as-is by both apps, so write it as a sentence a person can act on. `code` is a stable machine value (Section 16.2). `errors` holds per-field messages for validation failures (`422`).

Statuses: `400` malformed, `401` not signed in, `403` not allowed, `404` not found **or outside the caller's company/team**, `409` duplicate or invalid state transition, `422` validation or business rule, `429` rate limit, `500` unexpected. Never fabricate a record to hide a failure.

### 1.5 Roles and permissions

Add these permission keys (module `workforce_supervisor`). The dashboard currently gates the page with `order_task_management / view_orders`; replace that with the keys below.

| Key | Allows |
|---|---|
| `view_workforce` | Read everything in this module |
| `manage_workforce_config` | Change industry, terminology, report form, KPI weights, pay rules, attendance rule, templates |
| `manage_supervisors` | Add, edit, suspend supervisors; resend invites |
| `manage_workers` | Add and edit field workers |
| `manage_tasks` | Create, edit, cancel, reassign tasks and routines |
| `review_tasks` | Approve or return submitted work; record inspections |
| `review_reports` | Approve or return daily reports |
| `manage_incidents` | Edit and close incidents |
| `manage_kpi_scores` | Enter manual KPI scores |
| `approve_payroll` | Generate, approve and mark supervisor payroll paid |

A user with the `supervisor` role has an implicit, **limited** set, always scoped to their own team (Section 18). What a supervisor may do in the mobile app is also controlled by `config.permissions` (Section 2.1).

### 1.6 Offline, retries and "send only once"

The mobile app works offline. Changes made without a connection show as "waiting to send" and are replayed when the connection returns. A retry must never create a second record.

- Every **write** request from the mobile app carries a header `Idempotency-Key: <client-generated unique id>`. The same key sent again returns the **original response** and changes nothing. Keep keys for at least 7 days.
- Where a natural key exists, the server must also enforce it (listed per endpoint and in Section 18), because a different key could still describe the same fact.
- Replays may arrive **hours later and out of order**. Always take the time of the event from the request (`recorded_at`, `at`) and store the server receive time separately as `received_at`.

### 1.7 Files (photos and evidence)

Photos are uploaded first (#79), then referenced by id. Endpoints that accept evidence take `evidence: ["file_..."]`, never raw image data. Responses return `evidence` as an array of `{ "id", "url", "thumb_url" }`.

### 1.8 Location checks (`site`)

Progress updates, checklist ticks, reports and incidents can carry `gps`. The **server** works out whether the point is inside the location's geofence and stores the result; the client's own opinion is not trusted.

```json
"gps": { "lat": 6.5244, "lng": 3.3792, "accuracy_m": 12 }
```

Stored/returned as `"site": "on_site" | "near_site" | "off_site" | "unknown"` and `"distance_m": 38`.

- `on_site`: inside the geofence radius.
- `near_site`: within 25% outside the radius (counts half in GPS compliance).
- `off_site`: further out.
- `unknown`: no usable GPS (missing, or `accuracy_m` worse than the work area's rule). Never penalise `unknown`.

The geofence comes from the linked Work Area (see `WORK_AREAS_API.md`, geofence check endpoint 27).

---

## 2. Data objects

All objects below are returned by the endpoints in Sections 4–16. Fields marked *(server)* are set by the server and ignored if sent.

### 2.1 WorkspaceConfig

A company can run several workspaces (for example "Acme Construction" and "Acme Retail"). Nothing is shared between workspaces.

```json
{
  "industry": "construction",
  "terms": {
    "location": "Site", "locations": "Sites",
    "supervisor": "Site Supervisor", "supervisors": "Site Supervisors",
    "worker": "Worker", "workers": "Workers",
    "task": "Task", "tasks": "Tasks"
  },
  "currency": { "code": "NGN" },
  "units": ["blocks", "sq m", "cu m", "m", "bags", "units"],
  "incident_types": ["Safety incident", "Near miss", "Equipment issue", "Material shortage", "Site damage"],
  "attendance": { "shift_start": "08:00", "grace_minutes": 15 },
  "verification": { "random_inspection_percent": 10 },
  "report": {
    "include_attendance": true,
    "required_days": [1, 2, 3, 4, 5, 6],
    "cutoff_hour": 20,
    "fields": [
      { "id": "fld_1", "label": "Weather", "type": "select", "required": false, "options": ["Clear", "Rain", "Extreme heat"], "help": null }
    ]
  },
  "kpi": [ /* KpiMetricConfig, see 2.2 */ ],
  "pay": {
    "bonus_mode": "proportional",
    "min_score_for_bonus": 60,
    "tiers": [ { "min_score": 90, "payout_percent": 100 }, { "min_score": 75, "payout_percent": 75 } ]
  },
  "permissions": { "create_tasks": true, "reassign_tasks": false, "manage_team": true, "review_own_tasks": false }
}
```

| Field | Notes |
|---|---|
| `industry` | `construction`, `logistics`, `retail`, `manufacturing`, `healthcare`, `facilities`, `custom` |
| `terms` | Wording used by every label in web and mobile. Plurals included |
| `attendance.shift_start` | Default shift start. A work area's own working hours, if it has them, override this for people assigned there |
| `attendance.grace_minutes` | Minutes after the shift start that still count as on time. Admin-set; default `15` |
| `verification.random_inspection_percent` | `0–100`. Share of finished tasks picked for a site inspection (Section 18, rule 9) |
| `report.required_days` | `0 = Sunday … 6 = Saturday` |
| `report.cutoff_hour` | `0–23`. A report filed after `HH:59:59` of that day is late |
| `report.fields[].type` | `number`, `text`, `longtext`, `yesno`, `rating` (1–5), `select`, `photo` |
| `pay.bonus_mode` | `none`, `proportional`, `tiered` |
| `permissions` | What a **supervisor** may do in the mobile app |

### 2.2 KpiMetricConfig

```json
{
  "id": "kpi_attendance",
  "label": "Team attendance",
  "description": "Workers present ÷ workers assigned across submitted daily reports.",
  "weight": 15,
  "enabled": true,
  "source": "system",
  "system_key": "attendance_rate",
  "field_id": null,
  "direction": null,
  "target": null
}
```

- `source`: `system` (calculated, uses `system_key`), `report_field` (taken from a daily-report question, uses `field_id`; only `rating`, `yesno`, `number` fields), `manual` (a manager enters a 0–100 score per month).
- `system_key` is one of the eleven in Section 11 (calculation).
- `direction` / `target`: for `number` report fields only. `higher` = bigger is better; `lower` = smaller is better. `target` is the answer that earns 100%.
- Enabled weights must total exactly `100`; the server rejects otherwise (`422 KPI_WEIGHTS_NOT_100`).

### 2.3 TaskTemplate

```json
{
  "id": "tpl_01",
  "name": "Block laying",
  "unit": "blocks",
  "default_target": 500,
  "requires_review": true,
  "requires_evidence": true,
  "verification": "remote",
  "checklist": ["Mark out", "Mix mortar", "Lay courses"],
  "checklist_label": "Steps"
}
```

`verification`: `automatic`, `remote`, `physical` (Section 2.4). If omitted, `remote` when `requires_review` else `automatic`.

### 2.4 Task

```json
{
  "id": "tsk_01",
  "code": "TSK-014",
  "title": "Lay blocks, block B",
  "description": "Ground floor, east wall.",
  "template_id": "tpl_01",
  "location_id": "wa_77",
  "supervisor_id": "sup_3",
  "worker_ids": ["wrk_8", "wrk_9"],
  "unit": "blocks",
  "target_quantity": 500,
  "submitted_output": 320,
  "reviewed_output": 0,
  "approved_output": 0,
  "status": "in_progress",
  "priority": "normal",
  "requires_review": true,
  "requires_evidence": true,
  "verification": "remote",
  "inspection_required": "random",
  "starts_at": "2026-12-09T07:00:00Z",
  "due_at": "2026-12-09T16:00:00Z",
  "checklist": [
    { "id": "chk_1", "label": "Mark out", "done": true, "done_at": "2026-12-09T07:40:00Z", "site": "on_site" }
  ],
  "progress": [ /* TaskProgressEntry */ ],
  "completion": null,
  "inspection": null,
  "rework_count": 0,
  "review_note": null,
  "completed_at": null,
  "created_at": "2026-12-08T15:00:00Z",
  "created_by": "Amaka Obi",
  "schedule_id": null,
  "occurrence_date": null
}
```

| Field | Values / notes |
|---|---|
| `status` | `assigned`, `in_progress`, `on_hold`, `under_review`, `rework`, `completed`, `cancelled` |
| `priority` | `low`, `normal`, `high`, `urgent` |
| `verification` | `automatic` (system approves if checks pass), `remote` (a reviewer looks at the evidence), `physical` (someone visits the site) |
| `inspection_required` *(server)* | `physical`, `random`, or `null`. See Section 18, rule 9 |
| `submitted_output` | Cumulative output reported. Set only by progress entries |
| `reviewed_output` / `approved_output` | Set by the reviewer; `approved_output ≤ submitted_output` |
| `schedule_id`, `occurrence_date` | Set when a routine created the task for one day |

**TaskProgressEntry**

```json
{
  "id": "prg_01",
  "increment": 120,
  "cumulative": 320,
  "created_at": "2026-12-09T11:02:00Z",
  "recorded_by": "Ibrahim Musa",
  "source": "mobile",
  "note": "East wall to window height",
  "evidence": [ { "id": "file_9", "url": "https://...", "thumb_url": "https://..." } ],
  "site": "on_site",
  "distance_m": 41
}
```

**CompletionRecord** (the accountability trail; set when work is handed in, extended on approval)

```json
{
  "mode": "on_behalf",
  "executor_id": "wrk_8",
  "executor_name": "Musa Ibrahim",
  "executor_role": "worker",
  "submitted_by_id": "sup_3",
  "submitted_by_name": "Ibrahim Musa",
  "submitted_at": "2026-12-09T15:30:00Z",
  "reason": "Worker's phone is damaged",
  "approved_by_id": null,
  "approved_by_name": null,
  "approved_at": null
}
```

`mode`: `self` (worker did and submitted), `on_behalf` (worker did, supervisor submitted), `supervisor_did` (the supervisor did the work). `reason` is **required** for `on_behalf` and `supervisor_did`. For an automatic approval the server sets `approved_by_id: "system"`, `approved_by_name: "Automatic check"`.

**Inspection**

```json
{
  "reason": "random",
  "inspector_id": "usr_12",
  "inspector_name": "Chika Eze",
  "done_at": "2026-12-09T17:10:00Z",
  "result": "passed",
  "note": "Wall plumb and level"
}
```

### 2.5 RoutineSchedule

A repeating job. The server creates the task on each chosen day (Section 8).

```json
{
  "id": "rtn_01", "title": "Evening patrol", "template_id": "tpl_05",
  "location_id": "wa_77", "supervisor_id": "sup_3", "worker_ids": ["wrk_8"],
  "days": [1, 2, 3, 4, 5], "start_hour": 18, "due_hour": 22,
  "target": 1, "unit": "rounds", "active": true, "created_at": "2026-12-01T09:00:00Z"
}
```

### 2.6 Supervisor

```json
{
  "id": "sup_3",
  "staff_id": "staff_7f42",
  "name": "Ibrahim Musa",
  "phone": "+2348031234567",
  "email": "ibrahim@example.com",
  "employee_code": "EMP-0042",
  "title": "Site Supervisor",
  "location_ids": ["wa_77"],
  "fixed_pay": 120000,
  "max_bonus": 50000,
  "status": "active",
  "invited_at": "2026-11-01T09:00:00Z",
  "activated_at": "2026-11-02T10:12:00Z",
  "created_at": "2026-11-01T09:00:00Z",
  "notes": null
}
```

`staff_id` links to the staff record in User Roles & Permissions, which remains the source of name, phone and email. `status`: `invited`, `active`, `suspended`. A suspended supervisor cannot sign in to the supervisor area and cannot be assigned new work.

### 2.6a Worker (team member)

```json
{
  "id": "wrk_8",
  "staff_id": "staff_9a10",
  "name": "Musa Ibrahim",
  "phone": "+2348020000001",
  "supervisor_id": "sup_3",
  "location_id": "wa_77",
  "status": "active",
  "kind": "field_worker",
  "added_by": "sup_3"
}
```

`status`: `active`, `inactive`. `staff_id` is what lets a supervisor clock the person in (the ID-card QR contains the staff id). A team entry without a `staff_id` cannot be clocked in by QR and is flagged in the web view.

### 2.7 AttendanceMark

```json
{
  "worker_id": "wrk_8",
  "date": "2026-12-09",
  "status": "late",
  "clock_in": "2026-12-09T08:41:00Z",
  "clock_out": null,
  "source": "id_card",
  "reason": null,
  "evidence": [],
  "marked_by": "sup_3",
  "site": "on_site"
}
```

- `status` (arrival): `present`, `late`, `absent`. Calculated by the server (Section 6 (how Late and Absent are decided)). `clock_out` is stored separately; the screens show "Clocked out" when `clock_out` is set and the person was not absent.
- `source`: `self` (their own phone, checked against the Work Area), `id_card` (supervisor scanned the QR), `manual` (exception: needs `reason` and `evidence`).

### 2.8 DailyReport

```json
{
  "id": "rpt_01",
  "supervisor_id": "sup_3",
  "location_id": "wa_77",
  "report_date": "2026-12-09",
  "workers_assigned": 12,
  "workers_present": 11,
  "attendance": [ /* AttendanceMark snapshot */ ],
  "site": "on_site",
  "distance_m": 55,
  "answers": { "fld_1": "Clear", "fld_2": 4, "fld_3": true },
  "submitted_at": "2026-12-09T17:45:00Z",
  "source": "mobile",
  "review_status": "submitted",
  "review_note": null,
  "reviewed_at": null
}
```

`review_status`: `submitted`, `approved`, `returned`. `workers_present` = present + late. `answers` is keyed by `report.fields[].id`; values are string, number or boolean.

### 2.9 Incident

```json
{
  "id": "inc_01",
  "code": "INC-007",
  "type": "Safety incident",
  "severity": "high",
  "title": "Scaffold plank cracked",
  "description": "Plank split under load, nobody hurt.",
  "evidence": [],
  "location_id": "wa_77",
  "supervisor_id": "sup_3",
  "reported_at": "2026-12-09T10:20:00Z",
  "reported_by": "Ibrahim Musa",
  "source": "mobile",
  "status": "open",
  "owner_id": "sup_3",
  "updates": [ { "id": "upd_1", "at": "2026-12-09T11:00:00Z", "text": "Plank replaced." } ],
  "resolution": null,
  "closed_at": null,
  "site": "on_site"
}
```

`severity`: `low`, `medium`, `high`, `critical`. `status`: `open`, `investigating`, `closed`. `type` must be one of `config.incident_types`. `code` is generated by the server per workspace, increasing, never reused.

### 2.10 KPI result

```json
{
  "supervisor_id": "sup_3",
  "period": "2026-12",
  "score": 82.4,
  "eligible_weight": 85,
  "components": [
    {
      "metric_id": "kpi_attendance",
      "label": "Team attendance",
      "source": "system",
      "weight": 15,
      "achievement": 91.7,
      "evidence_count": 22,
      "detail": "242 present of 264 assigned across 22 reports.",
      "weighted_score": 16.2
    }
  ]
}
```

`achievement` is `null` when there is no evidence yet (the component is "N/A" and its weight is shared among components that have evidence). `score` is `null` when no component has evidence.

### 2.11 Payroll record

```json
{
  "id": "pay_01",
  "supervisor_id": "sup_3",
  "period": "2026-12",
  "fixed_pay": 120000,
  "max_bonus": 50000,
  "kpi_score": 82.4,
  "bonus": 41200,
  "allowances": [ { "id": "itm_1", "label": "Transport", "amount": 10000 } ],
  "deductions": [ { "id": "itm_2", "label": "Cash advance", "amount": 15000 } ],
  "net_pay": 156200,
  "status": "pending",
  "created_at": "2026-12-31T09:00:00Z",
  "approved_at": null,
  "paid_at": null,
  "payment_reference": null
}
```

`net_pay` *(server)* = `fixed_pay + bonus + Σ allowances − Σ deductions`. `status`: `pending`, `approved`, `paid`.

---

## 3. Existing endpoints these screens already use (keep as they are)

These are live today. The apps call them already; the notes say what the supervisor flows need from them. Nothing here is a new build unless marked **change**.

| Endpoint | Used by | Notes |
|---|---|---|
| `POST /staff/login`, `/staff/verify_email`, `/resend-verification` | Mobile login | **Change:** the login response must include `role` and `staff_id`; for a supervisor also `supervisor_id` and `workspace_id` |
| `GET /{company_id}/all_staffs` | Web supervisor picker, mobile staff names | Returns staff directory. Needs `role`, `job_title`, `department`, `status` |
| `POST /staffs/{company_id}/create/{manager_id}` | Mobile "Add a field worker" | **Change:** see #24. Accepts `email: ""` for a field worker; must create no login |
| `GET /attendance/status/{staff_id}` | Mobile clock-in screens | Returns `CHECKED_IN` / `CHECKED_OUT` plus times |
| `POST /attendance/check-in`, `POST /attendance/check-out` | Worker's own phone | **Change:** response should include the calculated `status` (`present`/`late`) (Section 6 (how Late and Absent are decided)) |
| `POST /clock-in/{company_id}/{staff_id}?manager_id=` | Supervisor scans an ID card | **Change:** see #30 |
| `GET /tasks/{company_id}/{staff_id}/my-tasks`, `PATCH .../tasks/...` | Field-rep Tasks screen | Existing CRM tasks. Supervisor operational tasks are a **separate** resource (Section 7) so the CRM task flow is not disturbed |
| `GET /work-areas/...`, `/work-areas/check`, `/work-areas/mine` | Web location picker, mobile site check | See `WORK_AREAS_API.md`. Work Areas are the source of truth for locations and geofences |
| `POST /travel/tracking/batch` | Mobile background tracking | See the tracking batch spec. Not duplicated here |
| `/workers`, `/attendance/clock-in`, `/attendance/clock-out`, payout endpoints | Mobile "Day workers" | See `DAILY_ATTENDANCE_PAYOUT_API.md`. Day workers are paid daily and are **out of scope** for this document |

---

## 4. Workspaces and configuration

A workspace holds one industry's configuration and data. The admin dashboard creates and switches workspaces. **The mobile app must read its configuration from the server** (today the supervisor picks an industry on the phone, which is only for testing).

### 1. List industry presets
`GET /workforce/industries`

The starting configuration for each industry. Today these are hard-coded in the web app (`src/api/supervisor-kpi/presets.ts`); the backend may store them or serve a copy.

Response 200
```json
{
  "data": [
    {
      "key": "logistics",
      "label": "Logistics & Warehousing",
      "description": "Hubs, deliveries and dispatch.",
      "config": { /* WorkspaceConfig */ },
      "templates": [ /* TaskTemplate[] */ ]
    }
  ]
}
```

### 2. List workspaces
`GET /workforce/workspaces`

Response 200
```json
{
  "data": [
    { "id": "ws_1", "name": "Acme Construction", "industry": "construction", "is_active": true, "supervisor_count": 6, "worker_count": 48, "created_at": "2026-10-01T09:00:00Z" }
  ]
}
```

### 3. Create a workspace
`POST /workforce/workspaces` · permission `manage_workforce_config`
```json
{
  "name": "Acme Logistics",
  "industry": "logistics",
  "from_preset": true
}
```

`from_preset: true` copies the industry preset into the new workspace. Response 201
```json
{ "id": "ws_2", "name": "Acme Logistics", "industry": "logistics", "is_active": false, "config": { /* WorkspaceConfig */ }, "templates": [ /* TaskTemplate[] */ ], "created_at": "2026-12-09T09:00:00Z" }
```

### 4. Rename a workspace
`PATCH /workforce/workspaces/{id}`
```json
{ "name": "Acme Logistics Lagos" }
```
Response 200: the workspace (same shape as #3).

### 5. Switch the active workspace
`POST /workforce/workspaces/{id}/activate`

Marks it as the one the dashboard opens. Response 200: `{ "id": "ws_2", "is_active": true }`

### 6. Delete a workspace
`DELETE /workforce/workspaces/{id}` → 204

`409 WORKSPACE_HAS_PAYROLL` if any payroll record is `approved` or `paid`. Soft-delete recommended.

### 7. Get the configuration
`GET /workforce/workspaces/{id}/config`

Response 200: `WorkspaceConfig` (Section 2.1) plus `version`.

### 8. Get my configuration (mobile)
`GET /workforce/me/config`

The same data for the signed-in supervisor's workspace. The app calls it at sign-in and every time it opens, with `If-None-Match` / `ETag` so unchanged config costs nothing (`304`).

Response 200
```json
{
  "workspace_id": "ws_1",
  "version": 14,
  "config": { /* WorkspaceConfig */ },
  "templates": [ /* TaskTemplate[] */ ],
  "locations": [ /* Location[] (see #14) */ ],
  "me": { "supervisor_id": "sup_3", "staff_id": "staff_7f42", "name": "Ibrahim Musa", "permissions": { "create_tasks": true, "reassign_tasks": false, "manage_team": true, "review_own_tasks": false } }
}
```

### 9. Update the configuration
`PATCH /workforce/workspaces/{id}/config` (any section) or `PUT` (whole object) · permission `manage_workforce_config`
```json
{
  "attendance": { "shift_start": "08:00", "grace_minutes": 15 },
  "verification": { "random_inspection_percent": 10 }
}
```
Response 200: the full `WorkspaceConfig` with the new `version`.

Rules: enabled KPI weights total exactly 100 (`422 KPI_WEIGHTS_NOT_100`); `grace_minutes` 0–240; `random_inspection_percent` 0–100; `cutoff_hour` 0–23; `report.fields[].id` stays stable once created (a KPI may reference it). Changing the report form never rewrites old reports. Every change writes an audit entry (who, what, before, after).

Configuration applies from the next event. It must never re-grade past attendance, reports or closed payroll.

### 10. List task templates
`GET /workforce/workspaces/{id}/templates`

Response 200: `{ "data": [ /* TaskTemplate[] */ ] }`

### 11. Create a task template
`POST /workforce/workspaces/{id}/templates` · permission `manage_workforce_config`
```json
{
  "name": "Block laying",
  "unit": "blocks",
  "default_target": 500,
  "requires_review": true,
  "requires_evidence": true,
  "verification": "remote",
  "checklist": ["Mark out", "Mix mortar", "Lay courses"],
  "checklist_label": "Steps"
}
```
Response 201: `TaskTemplate` with `id`.

### 12. Update a task template
`PUT /workforce/workspaces/{id}/templates/{template_id}`

Body and response as #11 (response 200).

### 13. Delete a task template
`DELETE /workforce/workspaces/{id}/templates/{template_id}` → 204

Tasks already created from it keep working (they carry their own copy of the settings).

---

## 5. Locations, supervisors and team

### 14. List the workspace's locations
`GET /workforce/workspaces/{id}/locations`

A "location" in this module **is** a Work Area. The workspace stores which work areas it uses; name, coordinates, radius and status always come from the Work Area (`WORK_AREAS_API.md`).

Response 200
```json
{
  "data": [
    { "id": "wa_77", "source": "work_area", "name": "Lekki Site A", "address": "Lekki Phase 1, Lagos", "type": "site", "latitude": 6.4474, "longitude": 3.4723, "geofence_radius": 150, "status": "active" }
  ]
}
```
If a work area is deactivated its location shows as `archived`.

### 15. Link work areas to the workspace
`POST /workforce/workspaces/{id}/locations` · permission `manage_workforce_config`
```json
{ "work_area_ids": ["wa_77", "wa_78"] }
```
Response 201: `{ "data": [ /* Location[] */ ] }`

### 16. Unlink a work area
`DELETE /workforce/workspaces/{id}/locations/{work_area_id}` → 204

`409 LOCATION_IN_USE` if open tasks, or active supervisors/workers, still point at it.

### 17. Supervisor stats (cards)
`GET /workforce/supervisors/stats`
```json
{ "total": 12, "active": 9, "invited": 2, "suspended": 1, "average_score": 78.4, "below_target": 3 }
```

### 18. List supervisors
`GET /workforce/supervisors?search=&status=&location_id=&page=1&limit=25` · permission `view_workforce`

Response 200
```json
{
  "data": [
    {
      "id": "sup_3", "staff_id": "staff_7f42", "name": "Ibrahim Musa", "phone": "+2348031234567", "email": "ibrahim@example.com",
      "employee_code": "EMP-0042", "title": "Site Supervisor", "location_ids": ["wa_77"], "location_names": ["Lekki Site A"],
      "fixed_pay": 120000, "max_bonus": 50000, "status": "active", "worker_count": 12, "current_score": 82.4,
      "invited_at": "2026-11-01T09:00:00Z", "activated_at": "2026-11-02T10:12:00Z", "created_at": "2026-11-01T09:00:00Z", "notes": null
    }
  ],
  "meta": { "page": 1, "limit": 25, "total": 12, "total_pages": 1 }
}
```

### 19. Staff who can become supervisors (picker)
`GET /workforce/supervisors/available-staff?search=`

Staff not already supervisors in this workspace.

Response 200
```json
{ "data": [ { "id": "staff_7f42", "full_name": "Ibrahim Musa", "email": "ibrahim@example.com", "phone_number": "+2348031234567", "job_title": "Site Lead", "department": "Operations" } ] }
```

### 20. Add a supervisor
`POST /workforce/supervisors` · permission `manage_supervisors`
```json
{
  "staff_id": "staff_7f42",
  "employee_code": "EMP-0042",
  "title": "Site Supervisor",
  "location_ids": ["wa_77"],
  "fixed_pay": 120000,
  "max_bonus": 50000,
  "notes": null
}
```
Response 201: `Supervisor` with `status: "invited"` (Section 2.6).

Rules: `staff_id` belongs to the company and is not already a supervisor here (`409 ALREADY_A_SUPERVISOR`); the server sets that staff member's `role` to `supervisor` so the mobile app opens the supervisor area at login; `fixed_pay ≥ 0`, `max_bonus ≥ 0`.

### 21. Get a supervisor
`GET /workforce/supervisors/{id}`

Response 200: `Supervisor` plus `team` (`Worker[]`), `current_score`, and `executed_split` (`{ "by_workers": 18, "by_supervisor": 2, "on_behalf": 3 }`).

### 22. Update a supervisor
`PATCH /workforce/supervisors/{id}` · permission `manage_supervisors`
```json
{ "title": "Senior Site Supervisor", "location_ids": ["wa_77", "wa_78"], "fixed_pay": 135000, "max_bonus": 60000, "status": "active", "notes": "Promoted" }
```
Response 200: `Supervisor`.

Changing pay affects **future** payroll only; an approved or paid record keeps its snapshot. `status: "suspended"` revokes supervisor access immediately and cannot be assigned new work; open tasks are not reassigned automatically (the web asks the admin to).

### 23. Send or re-send the app invite
`POST /workforce/supervisors/{id}/invite`

Response 200: `{ "id": "sup_3", "status": "invited", "invited_at": "2026-12-09T09:00:00Z" }`

### 24. Register a field worker (existing endpoint, with changes)
`POST /staffs/{company_id}/create/{manager_id}`

Called by the supervisor's phone ("Add a field worker").
```json
{
  "email": "",
  "full_name": "Musa Ibrahim",
  "phone_number": "+2348020000001",
  "job_title": "Mason",
  "department": "Operations"
}
```
Response 201
```json
{ "id": "staff_9a10", "full_name": "Musa Ibrahim", "phone_number": "+2348020000001", "job_title": "Mason", "department": "Operations", "role": "field_worker" }
```

**Changes needed**
- An empty `email` means a **field worker without a login**. No invite and no credentials.
- Validation (the app mirrors it): `full_name` 2–50 letters and spaces; `phone_number` 3–20 characters of digits, `+ ( ) -` and spaces; `job_title` 2–50; `department` one of `Sales, Marketing, Operations, Finance, HR, IT, Other`.
- Duplicate phone within the company → `409` with a readable message ("That person is already registered.").
- Only a supervisor or admin may call it; a supervisor can create **only field workers**, never users with a login.
- `manager_id` is the supervisor's staff id.

### 25. Add a worker to a supervisor's team
`POST /workforce/workers`
```json
{ "staff_id": "staff_9a10", "supervisor_id": "sup_3", "location_id": "wa_77" }
```
Response 201: `Worker` (Section 2.6a).

For a supervisor caller, `supervisor_id` comes from the token and any other value is `403`. To keep the phone to one request, the server may do this automatically when #24 is called by a supervisor. Please confirm which you prefer (Section 19).

### 26. List workers
`GET /workforce/workers?supervisor_id=&location_id=&status=&search=&page=1&limit=25`

A supervisor only gets their own team.

Response 200
```json
{
  "data": [
    { "id": "wrk_8", "staff_id": "staff_9a10", "name": "Musa Ibrahim", "phone": "+2348020000001", "supervisor_id": "sup_3", "location_id": "wa_77", "status": "active", "kind": "field_worker", "has_staff_record": true, "added_by": "sup_3" }
  ],
  "meta": { "page": 1, "limit": 25, "total": 12, "total_pages": 1 }
}
```
`has_staff_record: false` flags a team entry that cannot be clocked in by QR.

### 27. Get a worker
`GET /workforce/workers/{id}`

Response 200: `Worker` plus `attendance_30d` (`{ "present": 20, "late": 3, "absent": 1 }`) and `tasks_30d` (`{ "assigned": 14, "completed": 12 }`).

### 28. Update a worker
`PATCH /workforce/workers/{id}`
```json
{ "supervisor_id": "sup_4", "location_id": "wa_78", "status": "inactive" }
```
Response 200: `Worker`. Only an admin may change `supervisor_id`.

### 29. Worker performance
`GET /workforce/workers/{id}/performance?period=2026-12`

Response 200
```json
{
  "worker_id": "wrk_8",
  "period": "2026-12",
  "attendance": { "days_expected": 20, "present": 17, "late": 2, "absent": 1, "punctuality_rate": 89.5 },
  "tasks": { "assigned": 14, "completed": 12, "on_time": 10, "rework": 1 },
  "recent_tasks": [ { "id": "tsk_01", "code": "TSK-014", "title": "Lay blocks, block B", "status": "completed", "due_at": "2026-12-09T16:00:00Z" } ]
}
```
Only tasks **the worker did** are credited. Tasks with `completion.mode = supervisor_did` are not theirs (Section 18, rule 12).

---

## 6. Attendance

### How Late and Absent are decided (server rule)

Let `deadline = date + shift_start + grace_minutes` in the company time zone, using the work area's working hours for that person if set (`rules.working_hours.start` in `WORK_AREAS_API.md`), else `config.attendance`.

| Situation | Result |
|---|---|
| Clock-in at or before `deadline` | `present` |
| Clock-in after `deadline` | `late` |
| No clock-in, and now is after `deadline` | `absent` (automatic) |
| No clock-in yet, and now is before `deadline` | not recorded yet (the apps show "waiting") |

The supervisor never chooses Late or Absent. The only manual path is #32.

### 30. Supervisor scans a staff ID card (existing endpoint, with changes)
`POST /clock-in/{company_id}/{staff_id}?manager_id={supervisor_staff_id}`

The QR code on the ID card contains the staff id. Header `Idempotency-Key`. Body (new, optional but wanted):
```json
{
  "recorded_at": "2026-12-09T08:41:00Z",
  "source": "id_card",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 9 }
}
```
Response 200
```json
{
  "message": "Clocked in",
  "staff_id": "staff_9a10",
  "check_in_time": "2026-12-09T08:41:00Z",
  "status": "late",
  "source": "id_card",
  "site": "on_site"
}
```
Rules: only the worker's supervisor (or an admin) may scan them (`403 NOT_YOUR_TEAM`); one valid clock-in per worker per day (a repeat returns the existing record with 200, or `409 ALREADY_CLOCKED_IN` if it is final); the card QR is a staff identifier, **not** a site code — there is no site QR.

The worker's own phone uses the existing `POST /attendance/check-in`, which checks the position against their Work Area. **Change:** both responses add `status` (`present` or `late`).

### 31. Check out (existing endpoint)
`POST /attendance/check-out`
```json
{ "company_id": "co_1", "staff_id": "staff_9a10", "recorded_at": "2026-12-09T17:02:00Z" }
```
Response 200: `{ "message": "Clocked out", "check_out_time": "2026-12-09T17:02:00Z" }`. Same permission and idempotency rules as #30.

### 32. Manual attendance (the exception)
`POST /workforce/attendance/manual` · header `Idempotency-Key`

For someone who cannot clock in (dead phone, torn ID card, no signal). **Always** needs a reason and a photo.
```json
{
  "worker_id": "wrk_8",
  "date": "2026-12-09",
  "status": "present",
  "recorded_at": "2026-12-09T08:50:00Z",
  "reason": "Phone battery dead and ID card torn",
  "evidence": ["file_55"],
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 15 }
}
```
Response 201: `AttendanceMark` (Section 2.7) with `source: "manual"`.

Rules: `status` is `present` or `absent` only — if `present`, the server still works out `present`/`late` from `recorded_at` against the deadline; `reason` at least 5 characters and at least one file id, else `422 MANUAL_ENTRY_INCOMPLETE`; natural key `(worker_id, date)`; a second manual entry replaces the first only if the first was also manual, else `409`. Rate-limit and alert managers when more than 20% of a team's marks in a week are manual.

### 33. Read attendance for a day
`GET /workforce/attendance?date=2026-12-09&supervisor_id=&location_id=&worker_id=`

`date` defaults to today. A supervisor sees only their team.

Response 200
```json
{
  "data": [
    { "worker_id": "wrk_8", "worker_name": "Musa Ibrahim", "date": "2026-12-09", "status": "late", "clock_in": "2026-12-09T08:41:00Z", "clock_out": null, "source": "id_card", "reason": null, "evidence": [], "marked_by": "sup_3", "site": "on_site" }
  ],
  "summary": { "assigned": 12, "present": 8, "late": 2, "absent": 1, "clocked_out": 4, "manual": 1, "not_reported": 1 }
}
```
People with no mark after the deadline are returned as `absent` (computed on read or by a scheduled job; pick one and keep it consistent with the KPI).

### 34. Attendance summary over a range
`GET /workforce/attendance/range?from=2026-12-01&to=2026-12-09&supervisor_id=`

Response 200
```json
{ "data": [ { "date": "2026-12-09", "assigned": 40, "present": 30, "late": 5, "absent": 3, "manual": 1 } ] }
```

---

## 7. Tasks

Supervisor operational tasks are a **separate resource** from CRM tasks (`/tasks/...`), so the existing field-rep flow is untouched.

### The automatic check

Run on submit for `verification: automatic`. It passes only if **all** are true:

1. At least one progress entry (with time and place) exists.
2. No progress entry has `site: "off_site"`.
3. Every checklist item is done.
4. If `requires_evidence`, at least one progress entry has evidence.
5. If `target_quantity > 0`, `submitted_output ≥ target_quantity`.

The failed rules are returned as plain sentences. The web and mobile show them to the person.

### 35. Task stats (cards)
`GET /workforce/tasks/stats?supervisor_id=&location_id=&period=2026-12`
```json
{ "total": 142, "assigned": 12, "in_progress": 18, "on_hold": 2, "under_review": 7, "rework": 3, "completed": 98, "cancelled": 2, "overdue": 3 }
```

### 36. List tasks
`GET /workforce/tasks?status=&supervisor_id=&worker_id=&location_id=&priority=&due_from=&due_to=&overdue=&schedule_id=&search=&page=1&limit=25&sort=due_at:asc`

`status` accepts a comma list. A supervisor sees only their tasks.

Response 200
```json
{
  "data": [ /* Task[] (Section 2.4), progress omitted in the list, with progress_count */ ],
  "meta": { "page": 1, "limit": 25, "total": 142, "total_pages": 6 }
}
```

### 37. Get a task
`GET /workforce/tasks/{id}`

Response 200: `Task` with full `progress`, `checklist`, `completion`, `inspection`.

### 38. Create a task
`POST /workforce/tasks` · permission `manage_tasks`, or a supervisor when `config.permissions.create_tasks` is true
```json
{
  "title": "Lay blocks, block B",
  "description": "Ground floor, east wall.",
  "template_id": "tpl_01",
  "location_id": "wa_77",
  "supervisor_id": "sup_3",
  "worker_ids": ["wrk_8", "wrk_9"],
  "unit": "blocks",
  "target_quantity": 500,
  "priority": "normal",
  "starts_at": "2026-12-09T07:00:00Z",
  "due_at": "2026-12-09T16:00:00Z",
  "verification": "remote",
  "requires_evidence": true,
  "checklist": ["Mark out", "Mix mortar", "Lay courses"]
}
```
Response 201: `Task` with a generated `code` (`TSK-014`, increasing per workspace) and `status: "assigned"`.

Rules: `due_at` after `starts_at`; `target_quantity ≥ 0`; all workers belong to the supervisor's team; a supervisor may only assign themselves as `supervisor_id`. Omitted fields default from the template. The server stores a **copy** of the template settings on the task.

### 39. Edit a task
`PATCH /workforce/tasks/{id}`
```json
{ "title": "Lay blocks, block B (east)", "priority": "high", "due_at": "2026-12-09T18:00:00Z", "target_quantity": 520, "worker_ids": ["wrk_8"] }
```
Response 200: `Task`.

Reassigning to another supervisor needs `config.permissions.reassign_tasks` or `manage_tasks`. Not allowed once `completed` or `cancelled` (`409`).

### 40. Hold, resume or cancel a task
`POST /workforce/tasks/{id}/status`
```json
{ "status": "cancelled", "reason": "Client postponed the job" }
```
`status`: `on_hold`, `in_progress`, `cancelled`. `cancelled` needs a reason. Cancelled work is neither credit nor penalty in KPI. Response 200: `Task`.

### 41. Start a task
`POST /workforce/tasks/{id}/start`

Moves `assigned` or `rework` to `in_progress`. Response 200: `Task`.

### 42. Log progress
`POST /workforce/tasks/{id}/progress` · header `Idempotency-Key`
```json
{
  "increment": 120,
  "note": "East wall to window height",
  "evidence": ["file_9"],
  "recorded_at": "2026-12-09T11:02:00Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 12 }
}
```
Response 201
```json
{
  "entry": { "id": "prg_01", "increment": 120, "cumulative": 320, "created_at": "2026-12-09T11:02:00Z", "recorded_by": "Ibrahim Musa", "source": "mobile", "note": "East wall to window height", "evidence": [ { "id": "file_9", "url": "https://...", "thumb_url": "https://..." } ], "site": "on_site", "distance_m": 41 },
  "submitted_output": 320,
  "status": "in_progress"
}
```
Rules: `increment > 0`; `cumulative` is computed by the server; entries are **append-only** (no edit, no delete); the first entry moves `assigned`/`rework` to `in_progress`; evidence is checked at hand-in, not here; `recorded_at` may be in the past (offline replay) but not in the future.

### 43. Tick a checklist item
`POST /workforce/tasks/{id}/checklist/{item_id}/toggle` · header `Idempotency-Key`
```json
{ "done": true, "recorded_at": "2026-12-09T07:40:00Z", "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 10 } }
```
Response 200: `{ "id": "chk_1", "label": "Mark out", "done": true, "done_at": "2026-12-09T07:40:00Z", "site": "on_site" }`

Send `done` explicitly (do not make it a flip) so a replayed request cannot undo itself.

### 44. Hand in finished work
`POST /workforce/tasks/{id}/submit` · header `Idempotency-Key`

Handing in is **not approval**.
```json
{
  "mode": "on_behalf",
  "reason": "Worker's phone is damaged",
  "executor_id": "wrk_8",
  "recorded_at": "2026-12-09T15:30:00Z"
}
```
- `mode`: `self`, `on_behalf`, `supervisor_did`. `reason` (min 5 characters) is required for `on_behalf` and `supervisor_did`.
- `executor_id` is required for `on_behalf`; for `supervisor_did` the executor is the caller; for `self` it is the caller (a worker with their own login).
- Allowed only when `status` is `in_progress` or `rework` (`409 TASK_NOT_SUBMITTABLE`). A second submit while `under_review` or `completed` returns the existing result.

By verification level:

| `verification` | What happens |
|---|---|
| `automatic` | Run the automatic check. **All pass:** `completed`, `reviewed_output = approved_output = submitted_output`, `completion.approved_by_id = "system"`. **Any fail:** `under_review`, waiting for a person |
| `remote` | `under_review`, waits for a reviewer |
| `physical` | `under_review`, also needs an inspection (#46) |

Response 200
```json
{
  "task": { /* Task */ },
  "result": "review",
  "automatic_check": { "passed": false, "failures": ["Evidence is required and none was added."] },
  "inspection_required": "random"
}
```
`result`: `review`, `approved`, or `failed` (automatic check failed, now waiting for a person).

### 45. Approve or return submitted work
`POST /workforce/tasks/{id}/review` · permission `review_tasks`

Approve
```json
{ "decision": "approve", "approved_output": 480, "note": "Good quality, 20 blocks cracked" }
```
Return for rework
```json
{ "decision": "return", "reason": "Courses are not level on the east wall" }
```
Response 200: `Task`.

Rules (Section 18):
- Task must be `under_review`. `approved_output` is between `0` and `submitted_output`; the server sets `reviewed_output = submitted_output`.
- **The approver cannot be the person who submitted it** (`403 APPROVER_NOT_ALLOWED`: "You submitted this, so someone else has to approve it.").
- If `completion.mode = supervisor_did`, only a manager or admin may approve (`403 APPROVER_NOT_ALLOWED`: "The supervisor did this task, so a manager or admin has to approve it.").
- If `inspection_required` is set, approval is refused until a **passed** inspection exists (`422 INSPECTION_REQUIRED`); after a failed one it is refused and the task must be returned (`422 INSPECTION_FAILED`).
- Approve → `completed`, `completed_at`, `completion.approved_by_*`. Return → `rework`, `rework_count + 1`, `review_note`. Repeating the same decision returns the current task.

### 46. Record a site inspection
`POST /workforce/tasks/{id}/inspection` · permission `review_tasks`
```json
{
  "result": "passed",
  "note": "Wall plumb and level",
  "recorded_at": "2026-12-09T17:10:00Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 8 }
}
```
Response 200: `Inspection` (Section 2.4).

Rules: `result` is `passed` or `failed`; `failed` needs a note. The inspector is **neither the executor nor the submitter** (`403 CANNOT_INSPECT_OWN_WORK`). The inspector's GPS should be on or near the location; an `off_site` inspection is accepted but flagged. Valid when `inspection_required` is set and the task is `under_review`, or `completed` for a random inspection recorded afterwards (a `failed` one then reopens it as `rework`). One result per task (`409 INSPECTION_ALREADY_RECORDED`) unless an admin re-inspects.

### 47. Delete a task
`DELETE /workforce/tasks/{id}` → 204 · permission `manage_tasks`

Only while `assigned` with no progress. Otherwise use `cancelled` (#40); tasks with progress or a completion are never hard-deleted.

---

## 8. Routines (repeating tasks)

Permission `manage_tasks`. The server creates the task on each chosen day. **Every day shortly after midnight (company time zone)** create one task per active routine whose `days` includes today's weekday, using the template's checklist, `start_hour`/`due_hour` for `starts_at`/`due_at`, `status: "assigned"`, `created_by: "Routine"`, `schedule_id`, `occurrence_date`. Natural key: `(schedule_id, occurrence_date)` is unique, so running the job twice creates nothing new.

### 48. List routines
`GET /workforce/routines?supervisor_id=&location_id=&active=`

Response 200: `{ "data": [ /* RoutineSchedule[] */ ] }`

### 49. Create a routine
`POST /workforce/routines`
```json
{
  "title": "Evening patrol",
  "template_id": "tpl_05",
  "location_id": "wa_77",
  "supervisor_id": "sup_3",
  "worker_ids": ["wrk_8"],
  "days": [1, 2, 3, 4, 5],
  "start_hour": 18,
  "due_hour": 22,
  "target": 1,
  "unit": "rounds",
  "active": true
}
```
Response 201: `RoutineSchedule` (Section 2.5).

### 50. Edit or pause a routine
`PATCH /workforce/routines/{id}`
```json
{ "active": false }
```
Response 200: `RoutineSchedule`.

### 51. Delete a routine
`DELETE /workforce/routines/{id}` → 204

Tasks already created stay.

### 52. Generate today's tasks now
`POST /workforce/routines/generate?date=2026-12-09`

Response 200: `{ "created": 3, "date": "2026-12-09" }` (`created: 0` when they already exist).

---

## 9. Daily reports

### 53. File a daily report
`POST /workforce/reports` · header `Idempotency-Key`
```json
{
  "report_date": "2026-12-09",
  "location_id": "wa_77",
  "answers": { "fld_1": "Clear", "fld_2": 4, "fld_3": true },
  "attendance": [
    { "worker_id": "wrk_8", "status": "present" },
    { "worker_id": "wrk_9", "status": "absent" }
  ],
  "recorded_at": "2026-12-09T17:45:00Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 14 }
}
```
Response 201: `DailyReport` (Section 2.8) with `review_status: "submitted"`.

Rules:
- The supervisor comes from the token.
- **Attendance is read from the real marks** (Section 6), not trusted from the request. The `attendance` array is optional; the server ignores values that contradict the stored marks, and returns the stored snapshot. `workers_assigned` and `workers_present` are computed.
- A report can be filed only once everyone is `present`, `late` or `absent`, else `422 ATTENDANCE_INCOMPLETE` with the names still waiting.
- Every `required` field in `config.report.fields` is answered and type-checked (`rating` 1–5, `number` numeric, `select` one of `options`, `yesno` boolean, `photo` file ids).
- Natural key `(supervisor_id, report_date)`. Filing again **replaces** the earlier report only if it is `returned`, else `409 REPORT_ALREADY_FILED`.
- Filed after `cutoff_hour:59:59` on `report_date` counts as late (used by the "Reporting discipline" KPI), judged by `recorded_at` so an offline report is not penalised for when the signal came back.

### 54. List reports
`GET /workforce/reports?supervisor_id=&location_id=&from=&to=&review_status=&page=1&limit=25`

A supervisor sees only their own.

Response 200
```json
{ "data": [ /* DailyReport[] */ ], "meta": { "page": 1, "limit": 25, "total": 64, "total_pages": 3 } }
```

### 55. Today's report (mobile Home)
`GET /workforce/reports/today`

Response 200: `{ "report": { /* DailyReport */ } | null, "due": true, "cutoff_at": "2026-12-09T19:59:59Z" }`

### 56. Get a report
`GET /workforce/reports/{id}`

Response 200: `DailyReport`.

### 57. Review a report (web)
`POST /workforce/reports/{id}/review` · permission `review_reports`
```json
{ "decision": "returned", "note": "Please add the weather and fix the headcount." }
```
`decision`: `approved` or `returned`; `returned` needs a note. Returned reports count as **missing** for the "Reporting discipline" KPI until resubmitted. Response 200: `DailyReport`.

---

## 10. Incidents

### 58. Incident stats (cards)
`GET /workforce/incidents/stats?period=2026-12`
```json
{ "total": 18, "open": 5, "investigating": 4, "closed": 9, "critical_open": 1, "by_type": [ { "type": "Safety incident", "count": 7 } ] }
```

### 59. List incidents
`GET /workforce/incidents?status=&severity=&type=&supervisor_id=&location_id=&from=&to=&page=1&limit=25`

Response 200
```json
{ "data": [ /* Incident[] */ ], "meta": { "page": 1, "limit": 25, "total": 18, "total_pages": 1 } }
```

### 60. Report an incident
`POST /workforce/incidents` · header `Idempotency-Key`
```json
{
  "type": "Safety incident",
  "severity": "high",
  "title": "Scaffold plank cracked",
  "description": "Plank split under load, nobody hurt.",
  "evidence": ["file_71"],
  "location_id": "wa_77",
  "recorded_at": "2026-12-09T10:20:00Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 11 }
}
```
Response 201: `Incident` (Section 2.9) with a generated `code` (`INC-007`, increasing per workspace, never reused) and `status: "open"`.

Rules: `type` is in `config.incident_types`; `title` required; the supervisor comes from the token. A `critical` incident also alerts managers (Section 14).

### 61. Get an incident
`GET /workforce/incidents/{id}`

Response 200: `Incident` with `updates`.

### 62. Edit an incident (web)
`PATCH /workforce/incidents/{id}` · permission `manage_incidents`
```json
{ "severity": "critical", "owner_id": "sup_4", "title": "Scaffold collapse", "description": "Updated after inspection." }
```
Response 200: `Incident`. Closed incidents are read-only except for admins.

### 63. Add a follow-up note
`POST /workforce/incidents/{id}/updates` · header `Idempotency-Key`
```json
{ "text": "Plank replaced.", "recorded_at": "2026-12-09T11:00:00Z" }
```
Moves `open` to `investigating`. A supervisor may update only their own incidents. Response 201: `{ "id": "upd_1", "at": "2026-12-09T11:00:00Z", "text": "Plank replaced." }`

### 64. Close an incident
`POST /workforce/incidents/{id}/close` · header `Idempotency-Key`
```json
{ "resolution": "Plank replaced and scaffold re-checked by the safety officer." }
```
`resolution` is required (min 5 characters). Response 200: `Incident` with `status: "closed"`, `closed_at`.

---

## 11. KPI

The server calculates KPI so web, mobile and payroll always agree. The clients only display it (the web Setup screen edits the weights via #9).

### Calculation (reference implementation: `src/api/supervisor-kpi/kpi.ts`)

For each **enabled** metric with `weight > 0`, work out `achievement` (0–100) and `evidence_count`. A metric with no evidence is "N/A".

```
eligible = metrics where achievement != null and evidence_count > 0
score    = Σ ( clamp(achievement, 0, 100) × weight / Σ weight(eligible) )
```

So the weight of an N/A metric is shared among the others; a supervisor is never scored 0 for something that has not happened. If nothing is eligible, `score = null`.

Per supervisor and `period`: tasks by `due_at` in the month; reports by `report_date`; incidents by `reported_at`. Cancelled tasks are ignored. "Due" tasks are those with `due_at ≤ now` or `status = completed`.

| `system_key` | `achievement` | `evidence_count` |
|---|---|---|
| `plan_completeness` | Average, over non-cancelled tasks, of the share of five checks passed at creation: target > 0, unit set, `due_at` after `starts_at`, at least one worker, description not empty | non-cancelled tasks |
| `output_achievement` | Average over started tasks with a target of `min(100, submitted_output ÷ target × 100)`. Per task and unit; **never sum across units** | started tasks with a target |
| `quality_pass_rate` | Average over tasks with `reviewed_output > 0` of `approved_output ÷ reviewed_output × 100` | tasks with reviewed output |
| `on_time_delivery` | Due tasks completed on or before `due_at` ÷ due tasks | due tasks |
| `completion_rate` | Due tasks with `status = completed` ÷ due tasks | due tasks |
| `attendance_rate` | `Σ workers_present ÷ Σ workers_assigned` over reports with `workers_assigned > 0` | those reports |
| `incident_control` | `max(0, 100 − Σ penalty)`; penalty `low 5, medium 15, high 30, critical 50` per incident. `null` when there are no reports and no incidents | reports + incidents |
| `punctuality` | Arrivals `present` ÷ arrivals (`present` + `late`), from attendance marks in the period's reports | arrivals |
| `rework_control` | Tasks with `rework_count = 0` ÷ tasks that were reviewed or reworked (`reviewed_output > 0` or `rework_count > 0`) | those tasks |
| `gps_compliance` | Over every located update (progress entries, ticked checklist items, reports) with `site` of `on_site`/`near_site`/`off_site`: `(on_site × 1 + near_site × 0.5) ÷ count`. `unknown` is ignored | located updates |
| `report_compliance` | Over each required day (per `required_days`) up to today that is **due** (past, or today with a report): on time = 1, late = 0.5, missing or `returned` = 0, divided by days due. Today with no report yet is not counted | required days due |

**`report_field` metric:** over reports in the period, `rating` → average of `answer ÷ 5 × 100`; `yesno` → share of `true`; `number` → each answer through `numberAchievement(value, target, direction)`:
- `higher`: `min(100, value ÷ target × 100)` (100 if `target ≤ 0`)
- `lower`: 100 if `value ≤ target`; 0 if `target ≤ 0`; otherwise `max(0, 100 − (value − target) ÷ target × 100)` (twice the target scores 0)

then average. **`manual` metric:** the manager's score for `(supervisor, metric, period)`; none = N/A.

Each component's `detail` text (for example "242 present of 264 assigned across 22 reports.") comes from the server so web and mobile show identical wording.

### 65. Get a supervisor's score
`GET /workforce/kpi?supervisor_id={id|me}&period=2026-12`

A supervisor may read only their own.

Response 200: `KPI result` (Section 2.10) plus, for the mobile Score screen, an `estimate`:
```json
{
  "supervisor_id": "sup_3",
  "period": "2026-12",
  "score": 82.4,
  "eligible_weight": 85,
  "components": [ /* KpiComponent[] */ ],
  "estimate": { "fixed_pay": 120000, "bonus": 41200, "projected_net": 161200 }
}
```
`estimate` uses the payroll bonus rule (Section 12) so the phone and payroll never disagree.

### 66. Scores for every supervisor
`GET /workforce/kpi/team?period=2026-12`

Response 200
```json
{ "data": [ { "supervisor_id": "sup_3", "name": "Ibrahim Musa", "score": 82.4, "rank": 2, "eligible_weight": 85, "executed_split": { "by_workers": 18, "by_supervisor": 2, "on_behalf": 3 } } ] }
```

### 67. Score history
`GET /workforce/kpi/history?supervisor_id={id|me}&from=2026-07&to=2026-12`

Response 200: `{ "data": [ { "period": "2026-12", "score": 82.4 }, { "period": "2026-11", "score": 79.0 } ] }`

### 68. Enter a manual KPI score (web)
`PUT /workforce/kpi/manual-scores` · permission `manage_kpi_scores`
```json
{ "supervisor_id": "sup_3", "metric_id": "kpi_site_inspection", "period": "2026-12", "score": 85, "note": "Monthly safety audit" }
```
`score` 0–100. One value per `(supervisor_id, metric_id, period)`; sending again replaces it and writes an audit entry. `metric_id` must be a `manual` metric. Not allowed once that month's payroll is `approved` or `paid` for the supervisor (`409 PERIOD_LOCKED`).

Response 200: `{ "id": "ms_1", "supervisor_id": "sup_3", "metric_id": "kpi_site_inspection", "period": "2026-12", "score": 85, "note": "Monthly safety audit", "recorded_at": "2026-12-09T09:00:00Z" }`

---

## 12. Payroll (supervisor fixed pay + KPI bonus)

Permission `approve_payroll` (read needs `view_workforce`).

### Bonus rule

```
if score is null OR bonus_mode = none OR max_bonus <= 0     → bonus = 0
if score < min_score_for_bonus                               → bonus = 0
if bonus_mode = proportional                                 → bonus = round(max_bonus × score / 100)
if bonus_mode = tiered  → pick the tier with the highest min_score ≤ score
                          → bonus = round(max_bonus × tier.payout_percent / 100)
net_pay = fixed_pay + bonus + Σ allowances − Σ deductions
```

### 69. List payroll records
`GET /workforce/payroll?period=2026-12&status=&supervisor_id=&page=1&limit=25`

Response 200
```json
{
  "data": [ /* PayrollRecord[] (Section 2.11), with supervisor_name */ ],
  "summary": { "count": 9, "pending": 4, "approved": 3, "paid": 2, "total_net": 1408000, "total_bonus": 312000 },
  "meta": { "page": 1, "limit": 25, "total": 9, "total_pages": 1 }
}
```

### 70. Generate the month's payroll
`POST /workforce/payroll/generate`
```json
{ "period": "2026-12" }
```
Creates a `pending` record for every **active** supervisor that has none for the period. Response 201: `{ "created": 4, "period": "2026-12" }`. Safe to call twice: natural key `(supervisor_id, period)`; never create duplicates (the web also guards against double clicks, the server must too).

### 71. Get a payroll record
`GET /workforce/payroll/{id}`

Response 200: `PayrollRecord`.

### 72. Recalculate from current data
`POST /workforce/payroll/{id}/recalculate`

Refreshes `kpi_score` and `bonus` (only while `pending`). Response 200: `PayrollRecord`.

### 73. Edit a payroll record
`PATCH /workforce/payroll/{id}`
```json
{ "fixed_pay": 125000, "max_bonus": 50000, "bonus": 40000 }
```
Only while `pending`. `bonus` is an override and is audited. Response 200: `PayrollRecord`.

### 74. Add an allowance or deduction
`POST /workforce/payroll/{id}/items`
```json
{ "kind": "allowances", "label": "Transport", "amount": 10000 }
```
`kind`: `allowances` or `deductions`; `amount ≥ 0`. Only while `pending`. Response 201: `PayrollRecord`.

### 75. Remove an allowance or deduction
`DELETE /workforce/payroll/{id}/items/{item_id}` → 200 with `PayrollRecord` (only while `pending`).

### 76. Approve payroll
`POST /workforce/payroll/approve`
```json
{ "ids": ["pay_01", "pay_02"] }
```
Locks amounts and snapshots `kpi_score`. A person who changed a record's amounts or items cannot also approve it (`403 APPROVER_NOT_ALLOWED`). Response 200: `{ "approved": ["pay_01", "pay_02"], "skipped": [ { "id": "pay_03", "reason": "Already approved" } ] }`

### 77. Mark paid
`POST /workforce/payroll/{id}/paid`
```json
{ "reference": "NIBSS-847211", "paid_at": "2026-12-31T12:00:00Z" }
```
Only after `approved`. Response 200: `PayrollRecord` with `status: "paid"`.

### 78. Payslip
`GET /workforce/payroll/{id}/payslip`

PDF (`Accept: application/pdf`) or the `PayrollRecord` JSON.

Rules: status moves `pending → approved → paid` only (an audited admin reversal is the one exception). Approved and paid records are **locked**: amounts, items and the KPI snapshot cannot change; corrections happen in the next period. `kpi_score` is refreshed from Section 11 until approved, then frozen.

---

## 13. Uploads (photos and evidence)

### 79. Upload a photo
`POST /workforce/uploads` · `multipart/form-data` · header `Idempotency-Key`

Fields: `file` (required), `purpose` (`task_progress`, `manual_attendance`, `report`, `incident`, `inspection`).

Response 201
```json
{ "id": "file_9", "url": "https://cdn.traccbox.com/…/file_9.jpg", "thumb_url": "https://…/file_9_t.jpg", "content_type": "image/jpeg", "size_bytes": 184233, "created_at": "2026-12-09T11:01:00Z" }
```
Images only (`jpeg`, `png`, `heic`), 10 MB maximum (the app compresses to roughly 0.5 quality). Keep the capture time and GPS from EXIF if present. Files belong to the company; only its users can read them. `413` / `415` with a readable message otherwise. An unused upload may be deleted after 7 days.

---

## 14. Dashboard overview and notifications

### 80. Overview (web)
`GET /workforce/overview?period=2026-12`

What the Overview screen shows, in one call.

Response 200
```json
{
  "today": { "date": "2026-12-09", "attendance": { "assigned": 40, "present": 30, "late": 5, "absent": 3, "not_reported": 2 } },
  "tasks": { "assigned": 12, "in_progress": 18, "under_review": 7, "overdue": 3, "completed_this_period": 142 },
  "reports": { "required_today": 6, "filed": 4, "late": 1, "returned": 1 },
  "incidents": { "open": 5, "critical_open": 1 },
  "supervisors": [ { "supervisor_id": "sup_3", "name": "Ibrahim Musa", "score": 82.4, "rank": 2, "executed_split": { "by_workers": 18, "by_supervisor": 2, "on_behalf": 3 } } ],
  "needs_attention": [ { "type": "task_overdue", "task_id": "tsk_01", "text": "Lay blocks, block B is 2 hours overdue" } ]
}
```
`executed_split` counts completed or submitted tasks by who actually did them (workers; supervisor; done by a worker but submitted by the supervisor).

### 81. List notifications
`GET /workforce/notifications?unread=true&page=1&limit=25`

Response 200
```json
{ "data": [ { "id": "ntf_1", "type": "task_returned", "title": "Task sent back", "body": "Lay blocks, block B needs rework.", "entity": "task", "entity_id": "tsk_01", "read": false, "created_at": "2026-12-09T16:00:00Z" } ], "meta": { "page": 1, "limit": 25, "total": 3, "total_pages": 1 } }
```

| Event | Goes to |
|---|---|
| Task assigned or reassigned | The supervisor |
| Work submitted for review | Reviewers with `review_tasks` |
| Task returned for rework | The supervisor |
| Daily report returned | The supervisor |
| Report not filed by cutoff | The supervisor and their manager |
| Critical incident reported | Managers with `manage_incidents` |
| Manual attendance above the weekly threshold | Managers |
| Payroll approved / paid | The supervisor |

### 82. Mark a notification read
`POST /workforce/notifications/{id}/read` → 200 `{ "id": "ntf_1", "read": true }`

### 83. Register a phone for push notifications
`POST /workforce/devices`
```json
{ "token": "fcm_token_here", "platform": "android" }
```
Response 201: `{ "id": "dev_1" }`. Notifications (#81–#83) can follow after the core features.

---

## 15. Audit trail

### 84. List audit entries
`GET /workforce/audit?entity=task&entity_id=tsk_01&from=&to=&page=1&limit=25` · permission `view_workforce`

Record who, when, what, before and after for: configuration changes, supervisor changes, manual attendance, task review and inspection decisions, report reviews, manual KPI scores, payroll generation/approval/payment, and every "supervisor did it" hand-in. Entries are append-only.

Response 200
```json
{ "data": [ { "id": "aud_1", "at": "2026-12-09T17:12:00Z", "by": "Chika Eze", "action": "Task approved", "entity": "task", "entity_id": "tsk_01", "before": "Pending verification", "after": "Completed", "reason": "Good quality" } ], "meta": { "page": 1, "limit": 25, "total": 1, "total_pages": 1 } }
```

---
## 16. Reference tables

### 16.1 Enumerations

| Name | Values |
|---|---|
| Industry | `construction`, `logistics`, `retail`, `manufacturing`, `healthcare`, `facilities`, `custom` |
| Task status | `assigned`, `in_progress`, `on_hold`, `under_review`, `rework`, `completed`, `cancelled` |
| Task priority | `low`, `normal`, `high`, `urgent` |
| Verification level | `automatic`, `remote`, `physical` |
| Completion mode | `self`, `on_behalf`, `supervisor_did` |
| Inspection reason / result | `physical`, `random` / `passed`, `failed` |
| Attendance status | `present`, `late`, `absent` |
| Attendance source | `self`, `id_card`, `manual` |
| Site check | `on_site`, `near_site`, `off_site`, `unknown` |
| Report review status | `submitted`, `approved`, `returned` |
| Report field type | `number`, `text`, `longtext`, `yesno`, `rating`, `select`, `photo` |
| Incident severity / status | `low`, `medium`, `high`, `critical` / `open`, `investigating`, `closed` |
| Supervisor status | `invited`, `active`, `suspended` |
| Worker status | `active`, `inactive` |
| KPI source | `system`, `report_field`, `manual` |
| System metric key | `plan_completeness`, `output_achievement`, `quality_pass_rate`, `on_time_delivery`, `completion_rate`, `attendance_rate`, `report_compliance`, `incident_control`, `punctuality`, `rework_control`, `gps_compliance` |
| Bonus mode | `none`, `proportional`, `tiered` |
| Payroll status | `pending`, `approved`, `paid` |

### 16.2 Error codes the screens rely on

| Code | Status | Message (shown as-is) |
|---|---|---|
| `APPROVER_NOT_ALLOWED` | 403 | "You submitted this, so someone else has to approve it." / "The supervisor did this task, so a manager or admin has to approve it." |
| `CANNOT_INSPECT_OWN_WORK` | 403 | "You did or handed in this job, so someone else has to inspect it." |
| `NOT_YOUR_TEAM` | 403 | "That person is not on your team." |
| `INSPECTION_REQUIRED` | 422 | "Record the site inspection before approving." |
| `INSPECTION_FAILED` | 422 | "The site inspection failed. Send the task back for rework." |
| `MANUAL_ENTRY_INCOMPLETE` | 422 | "Say why it could not be recorded normally, and add a photo." |
| `ATTENDANCE_INCOMPLETE` | 422 | "Some people have not been recorded yet: …" |
| `REPORT_ALREADY_FILED` | 409 | "A report for this day was already sent." |
| `TASK_NOT_SUBMITTABLE` | 409 | "This task cannot be handed in right now." |
| `ALREADY_CLOCKED_IN` | 409 | "That person is already clocked in today." |
| `ALREADY_A_SUPERVISOR` | 409 | "That person is already a supervisor." |
| `KPI_WEIGHTS_NOT_100` | 422 | "The enabled KPI weights must add up to 100." |
| `PERIOD_LOCKED` | 409 | "This month's payroll is already approved." |
| `LOCATION_IN_USE` | 409 | "Open work still uses this location." |
| `WORKSPACE_HAS_PAYROLL` | 409 | "This workspace has approved payroll and cannot be deleted." |

---

## 17. Screen-to-endpoint map

Numbers are the endpoint numbers above (`#18` = "List supervisors").

### 17.1 Web dashboard (`/dashboard/workforce-supervisor/...`)

| Screen | Reads | Writes |
|---|---|---|
| Onboarding / Workspaces (`workspaces`) | #1, #2 | #3, #4, #5, #6 |
| Overview (`/`) | #80, #33, #66 | #52 (generate today's tasks) |
| Supervisors (`supervisors`) | #17, #18, #19, `GET /{company_id}/all_staffs` | #20, #22, #23 |
| Supervisor detail (`supervisors/:id`) | #21, #65, #36, #54, #59 | #22 |
| Workers (`workers`, `workers/:id`) | #26, #27, #29 | #25, #28 |
| Tasks (list, task sheet, task detail) | #35, #36, #37 | #38, #39, #40, #45 (approve/return), #46 (inspection), #47 |
| Routines | #48 | #49, #50, #51, #52 |
| Incidents | #58, #59, #61 | #62, #63, #64 |
| Reports | #54, #56 | #57 |
| KPI (`kpi`) | #65, #66, #67 | #68 |
| Payroll (`payroll`) | #69, #71 | #70, #72, #73, #74, #75, #76, #77, #78 |
| Setup (`setup`) | #7, #10, #14, work areas | #9, #11, #12, #13, #15, #16 |
| Attendance today (on Overview) | #33 | none |
| Activity / history | #84 | none |

### 17.2 Mobile app (`/supervisor/...`)

| Screen | Reads | Writes |
|---|---|---|
| Sign-in and routing | login response (`role`, `staff_id`), #8 | none |
| Home (`Today`) | #8, #33 (today), #55, #36 (due today), #65 (own), #81 | none |
| My team (`Team`) | #26, #33 | #32 (manual attendance), #31 (clock out) |
| Add a field worker (`person/new`) | none | #24, then #25 |
| Clock someone in (`clockin`) | `GET /attendance/status/{staff_id}`, staff names | #30, #31 |
| Work (`Jobs`) and job (`job/[id]`) | #36, #37 | #41 (start), #42 (progress), #43 (checklist), #44 (hand in), #46 (inspection), #79 (photos) |
| Daily report (`report/new`) | #8, #33, #55 | #53, #79 |
| Reports (`Reports`) | #54 | none |
| Incidents (`incident/...`) | #59, #61 | #60, #63, #64, #79 |
| Score (`score`) | #65, #67 | none |
| Me (`me`) | #8 | none |
| Day workers (`day-workers/...`) | see `DAILY_ATTENDANCE_PAYOUT_API.md` | see `DAILY_ATTENDANCE_PAYOUT_API.md` |
| Offline bar ("waiting to send") | n/a | The app replays queued writes in order, each with its original `Idempotency-Key` |

---

## 18. Rules the server must enforce

The apps also check most of these for a better experience, but the apps can be bypassed. The server is the authority.

1. **Company scope.** Every read and write is limited to the token's company. Foreign ids return `404`.
2. **Team scope.** A supervisor sees and changes only their own team, tasks, reports, incidents and attendance.
3. **Late and Absent are calculated** (Section 6 (how Late and Absent are decided)). A client-sent `status` is never final for attendance.
4. **Manual attendance** always needs a reason (≥ 5 characters) and at least one photo.
5. **One attendance record per worker per day.** One clock-in; repeats are idempotent.
6. **Reports:** one per supervisor per date; replace only a returned one; attendance must be complete; attendance in the report is the stored marks.
7. **Handing in is not approval.** Only the automatic check or an authorised reviewer can set `completed`.
8. **Nobody approves their own work.** The approver must differ from the submitter. For `supervisor_did`, a manager or admin must approve. Also block an approver who is the `executor`.
9. **Inspections.**
   - `verification = physical`: always required.
   - Otherwise a task is picked for a random inspection when `hash(task.id) mod 100 < random_inspection_percent`, evaluated **by the server once, at submit time**, using a stable hash of the task id (so refreshing a screen never changes the answer). Store the result in `inspection_required`.
   - Approval is refused until a `passed` inspection exists. A `failed` inspection forces rework.
   - The inspector is neither the executor nor the submitter.
10. **Progress is append-only** and `cumulative` is server-computed. `approved_output ≤ submitted_output`.
11. **Never trust client location.** `site` and `distance_m` are computed from `gps` against the geofence; `unknown` is never penalised.
12. **Credit follows who did the work.** A worker is credited only for tasks where they are in `worker_ids` **and** `completion.mode ≠ supervisor_did`. Tasks the supervisor did count as the supervisor's own work (the "executed split").
13. **Supervisors add only field workers** (no login). Standard users are created on the dashboard only. A supervisor cannot create a user with a higher role.
14. **KPI weights** total 100 when saved. KPI is always server-calculated; payroll uses the same function.
15. **Locked periods.** Approved/paid payroll, and manual KPI scores for a locked month, cannot change. Configuration changes apply going forward only.
16. **Payroll:** one record per supervisor per month; status moves forward only; no approving your own edits.
17. **Routine tasks:** one per `(schedule_id, occurrence_date)`.
18. **Idempotency:** every write with `Idempotency-Key` is applied once; replays return the first response.
19. **Time:** an event's time is the client's `recorded_at` (not in the future, within 30 days), stored with the server `received_at`.
20. **Audit:** every item in Section 15 is logged and cannot be edited.
21. **Photos:** only the company can read them; images only; size limits (#79).
22. **Suspended supervisors** cannot sign in to the supervisor area or be assigned work.

---

## 19. Open questions and suggested build order

### 19.1 Questions for the backend team

1. **Worker linking.** Should `POST /staffs/{company}/create/{manager}` automatically add the person to the supervisor's workspace team (#25), or should the app make two calls?
2. **Role at login.** Can the login response carry `role`, `staff_id`, `supervisor_id`, `workspace_id`? The mobile app needs `role` to decide which area to open.
3. **Absent job.** Should `absent` be computed when attendance is read (simple, always correct) or written by a scheduled job at the end of the grace period?
4. **Work area hours.** Do Work Areas already store working hours? If yes, the server should prefer them over `config.attendance.shift_start`. If not, we use the workspace value.
5. **Time zone.** Where does the company time zone live today? Lateness and routine generation depend on it.
6. **Multiple workspaces per company.** Confirm this is acceptable. Otherwise we collapse it to one workspace per company and drop the workspace id from most paths.
7. **Existing roles.** Which existing permission module should hold the new keys in Section 1.5?
8. **Push notifications.** Is there already a push provider (FCM) we should reuse for notifications (#81–#83)?
9. **File storage.** Which storage and CDN will serve the uploads in Section 13?

### 19.2 Suggested build order

1. **Foundations:** role and ids in the login response, `Idempotency-Key` middleware, uploads (13), audit log (15), company time zone.
2. **Configuration:** industries, workspaces, config GET/PATCH, templates, locations (4, 5.1). This unblocks both apps reading real configuration.
3. **People:** supervisors, workers, and the field-worker creation change (5.2, 5.3).
4. **Attendance:** clock-in changes, manual attendance, attendance read (6). Unlocks the team and attendance screens.
5. **Tasks:** list/create/edit, progress, checklist, submit, review, inspection (7). Then routines (8).
6. **Reports and incidents** (9, 10).
7. **KPI** (11), then **payroll** (12), then the **overview** (14.1).
8. **Notifications** (14.2) last.

When an endpoint is ready, tell us and we switch that screen from sample data to the API; no other screen has to change.
