# Workforce & Supervisor — Frontend Integration Guide

Covers the Workforce & Supervisor module as it is built today: the web dashboard module and the
Supervisor area of the mobile app. Where this file and `WORKFORCE_SUPERVISOR_API.md` differ, this
file wins. That file was the contract; this one describes what got built, including where it
departs from the contract.

Endpoint numbers (`#38`, `#44`, …) match `WORKFORCE_SUPERVISOR_API.md`. Request bodies and the
data objects in its Section 2 are as written there unless a section below says otherwise.

Each group of endpoints ends with an example request and response for every endpoint in it. The
examples were recorded from real calls against the built API, so they show the actual fields:
- Paths are relative to `/api/v1`. The line under each path says whose token was used and
  whether an `Idempotency-Key` was sent.
- Ids are shortened to readable names such as `sup_1`, `wkr_2` or `tsk_1`; real ids are UUIDs.
- `…` means fields or list items left out. When an object was already shown in full earlier, a
  later example shows only its `id`, `status`, the fields that were sent and the fields that
  changed. Photo links are shortened to `https://res.cloudinary.com/…`.

## Base URL & auth

```
Base path: /api/v1/workforce        (new endpoints)
           /api/v1                  (existing endpoints listed under "Changes to endpoints you already use")
Auth:      Authorization: Bearer <access_token>
```

Every workforce endpoint needs the token. The company always comes from the token, never from the
request. An id belonging to another company, or to another supervisor's team, returns `404`.

Permissions are a new module, `workforce_supervisor`, with the 10 keys from Section 1.5 of the
spec. The defaults per role are below. Admins can still change any person's permissions, and the
company owner account can do everything.

| Permission | admin | manager | hr | sales rep | supervisor |
|---|---|---|---|---|---|
| `view_workforce` | ✓ | ✓ | ✓ | — | own team only |
| `manage_workforce_config` | ✓ | — | — | — | — |
| `manage_supervisors` | ✓ | ✓ | — | — | — |
| `manage_workers` | ✓ | ✓ | ✓ | — | own team, if `config.permissions.manage_team` |
| `manage_tasks` | ✓ | ✓ | — | — | own team, if `config.permissions.create_tasks` |
| `review_tasks` | ✓ | ✓ | — | — | only if `config.permissions.review_own_tasks`, and never work they did or handed in |
| `review_reports` | ✓ | ✓ | — | — | — |
| `manage_incidents` | ✓ | ✓ | — | — | add notes to and close their own incidents |
| `manage_kpi_scores` | ✓ | ✓ | — | — | — |
| `approve_payroll` | ✓ | — | — | — | — |

- **Sales reps get no workforce permissions by default.** Every person created through
  `POST /staffs/{company_id}/create` without a supervisor token is a sales rep, so giving them
  payroll approval by default would hand it to every field worker.
- **Staff whose saved permissions predate this module** get their role's defaults.
- **A supervisor's rights are implicit** and always limited to their own team. Whatever
  `supervisor_id` a supervisor sends, they get their own data.

---

## Core concepts

**One workspace per company.** The workspace `{id}` stays in the paths, so the calls are as
specified, but a company can create only one. A second `POST /workspaces` is
`409 WORKSPACE_EXISTS`, and `POST /workspaces/{id}/activate` always succeeds because that one
workspace is always active. Until the company creates it, every workforce endpoint that needs it
returns `404 WORKSPACE_NOT_SET_UP`. Use that to show the setup screen on the web and a
"not set up yet" message on the phone.

**Supervisors and workers are existing staff.**
- A supervisor is a `CompanyStaffs` person with `role: "supervisor"`.
- A team member (a "worker") links a staff record to one supervisor.
- Field workers a supervisor adds from the phone are staff records with `role: "field_worker"`
  and no login.
- A person is on at most one team. Assigning them to another team moves them.

**Two time formats, on purpose.**
- **New endpoints:** every timestamp is UTC with a `Z` (`2026-12-09T08:14:00Z`).
- **Existing attendance endpoints** (`/attendance/check-in`, `/attendance/check-out`,
  `/attendance/status/...`, `/clock-in/...`): `check_in_time` and `check_out_time` are still
  Lagos local time with no zone (`2026-12-09T09:14:00.000469`), exactly as before, so the
  current apps don't break.
- For any workforce screen, read attendance from `GET /workforce/attendance`, which returns UTC.

**Late and absent are always worked out by the server**, using the company's `timezone` (new
company field, default `Africa/Lagos`):
- deadline = shift start + `grace_minutes`;
- a work area's own `rules.working_hours.start` and `working_days` override the config shift for
  people assigned there;
- no clock-in after the deadline is `absent`, worked out when attendance is read. There is no
  nightly job, and someone who joined today is never absent for earlier days.

**Offline replays.**
- **`Idempotency-Key`** is accepted on every write and is **optional**, so older app versions
  keep working. Send one per action from the phone. The same key with the same body returns the
  original response. Keys are kept 7 days.
- **`recorded_at`** is the time the action happened on the phone, and lateness is judged by it.
  It may be at most 5 minutes in the future and at most 30 days old; otherwise you get `422`.

**Day numbers.** `config.report.required_days` and routine `days` use `0 = Sunday … 6 = Saturday`.

---

## Changes to endpoints you already use

1. **Login returns the supervisor ids (mobile).** `POST /staff/login` and `/staff/verify_email` now also return
   `staff_id`, `supervisor_id`, `supervisor_status` and `workspace_id` next to `role`.
   - `supervisor_id` is `null` for anyone who is not an active supervisor (including a suspended one).
   - `supervisor_status` is `invited`, `active` or `suspended`, and `null` for someone who is not a supervisor.
   - `workspace_id` is `null` until the company has set up its workspace.
   - Open the supervisor area when `role == "supervisor"` and `supervisor_id` is not null.
   - When `supervisor_status == "suspended"`, show a "You have been suspended" screen instead
     (see "Suspended supervisors" below).
   - An invited supervisor becomes `active` on their first sign-in.

2. **Check-in / check-out return the arrival status (mobile).**
   - `POST /attendance/check-in` and `POST /attendance/check-out` responses now include
     `status` (`present` / `late`), `source` (`self`) and `site`. The request bodies are
     unchanged; check-out also accepts an optional `recorded_at` (and optional `lat` / `lng`).
   - The body's `company_id` must be the caller's company.
   - A supervisor may now check in or out for people on their own team.
   - Both accept `Idempotency-Key`.
   - A suspended supervisor is refused, both for themselves and when someone else tries to check
     them in or out (see "Suspended supervisors" below).
   - `GET /attendance/status/{staff_id}` adds `supervisor_status` when the person is a supervisor.
     For a suspended one it also returns `"can_check_in": false` and the `message` to show, so the
     clock-in screen can be gated before the person taps.

3. **QR clock-in (#30) enforces the team rules when signed in (mobile).**
   `POST /clock-in/{company_id}/{staff_id}`
   - **Send the sign-in token.** With it, the scanner comes from the token and `?manager_id=` is ignored.
   - Only the worker's own supervisor may scan them, or office staff who are admins or have
     `manage_workers` or attendance-management rights. Anyone else gets `403 NOT_YOUR_TEAM`.
   - **Without a token it still works the old way**, but none of the team rules apply.
   - The optional body from the spec (`recorded_at`, `source`, `gps`) is accepted.
   - A second scan the same day returns the same record (`200`). After the person has checked out
     it returns `409 ALREADY_CLOCKED_IN`.

   ```json
   {
     "id": "…", "company_id": "…", "staff_id": "staff_9a10", "work_area_id": "wa_77",
     "attendance_date": "2026-12-09",
     "check_in_time": "2026-12-09T09:41:00", "check_out_time": null,
     "check_out_lat": null, "check_out_lng": null,
     "created_at": "…", "updated_at": "…",
     "status": "late", "source": "id_card", "site": "on_site",
     "message": "Clocked in"
   }
   ```

4. **Add a field worker (#24) (mobile).** `POST /staffs/{company_id}/create/{manager_id}` (or
   `/staffs/{company_id}/create`).
   - **Send the sign-in token.** With a supervisor's token:
     - the creator comes from the token, and the path's `{manager_id}` is ignored;
     - the person joins that supervisor's team in the same request;
     - `role` comes back as `field_worker`.
   - `"email": ""` (or no email) means a field worker with no login.
   - **Errors for a supervisor:**
     - sending a real email → `403 FIELD_WORKERS_ONLY`;
     - `config.permissions.manage_team` is off → `403 MANAGE_TEAM_OFF`;
     - the name, phone, job and department rules from the spec fail → `422 VALIDATION_FAILED`
       with per-field `errors`.
   - **A duplicate phone number** in the company is now `409 "That person is already registered."`
     for every caller, not only supervisors.
   - **Response:** now includes `manager_id`.
   - Created from the dashboard (no supervisor token), the person is still a sales rep, as before.

5. **Staff list.** `GET /{company_id}/all_staffs` now returns `manager_id`, which is who created each person.

6. **Company time zone (web).** `PUT /update/{company_id}` accepts a new field, `timezone`, an IANA
   name such as `"Africa/Lagos"`. An unknown zone is a `422`.
   - **Send the sign-in token.** When a token is sent, it must belong to the company or one of its admins.
   - Changing `timezone` always needs a token (`401` without).
   - Other fields still work without a token, so onboarding is unaffected.
   - An unknown company is now `404`; before, it was `500`.

### Examples

#### Sign in: request the code

**`POST /staff/login`** — no token

```json
{ "email": "ibrahim@acme.example" }
```

```json
// 200
{ "id": "staff_4" }
```

#### Sign in: verify the code

**`POST /staff/verify_email?id=staff_4&token=9913`** — no token

```json
// 200
{
  "id": "staff_4",
  "full_name": "Ibrahim Musa",
  "email": "ibrahim@acme.example",
  "phone_number": "+2348031234567",
  "job_title": "Site Lead",
  "department": "Operations",
  "profile_pic": null,
  "role": "supervisor",
  "permissions": /* the permissions object, unchanged */,
  "accept_invitation": false,
  "created_at": "2026-12-23T21:09:25",
  "company_id": "co_1",
  "access_token": "eyJhbGciOi…",
  "refresh_token": "eyJhbGciOi…",
  "token_type": "bearer",
  "staff_id": "staff_4",
  "supervisor_id": "sup_1",
  "supervisor_status": "active",
  "workspace_id": "ws_1"
}
```

#### Set the company time zone

**`PUT /update/{company_id}`** — as the admin

```json
{ "timezone": "Africa/Lagos" }
```

```json
// 200
{
  "status": "success",
  "message": "Company updated successfully",
  "company": {
    "company_name": "Acme Construction Ltd",
    "company_industry": null,
    "phone_number": null,
    "address": null,
    "city": null,
    "zip_code": null,
    "country": null,
    "currency": null,
    "image_url": null,
    "timezone": "Africa/Lagos"
  }
}
```

#### Staff list

**`GET /{company_id}/all_staffs`** — as the admin

```json
// 200
[
  {
    "id": "staff_1",
    "full_name": "Ada Okafor",
    "email": "ada@acme.example",
    "profile_pic": null,
    "phone_number": "+2348030000001",
    "job_title": "Operations Director",
    "department": "Operations",
    "role": "admin",
    "accept_invitation": false,
    "is_active": true,
    "created_at": "2026-12-23T21:09:25",
    "attendance_records": [],
    "manager_id": null
  },
  …
]
```

---

## Endpoints

### Setup and configuration (#1–#16) — web, plus `GET /me/config` for mobile

```http
GET    /industries
GET    /workspaces
POST   /workspaces
PATCH  /workspaces/{id}
POST   /workspaces/{id}/activate
DELETE /workspaces/{id}
GET    /workspaces/{id}/config
PATCH  /workspaces/{id}/config          (any section)
PUT    /workspaces/{id}/config          (whole object)
GET    /me/config
GET    /workspaces/{id}/templates
POST   /workspaces/{id}/templates
PUT    /workspaces/{id}/templates/{template_id}
DELETE /workspaces/{id}/templates/{template_id}
GET    /workspaces/{id}/locations
POST   /workspaces/{id}/locations       { "work_area_ids": [...] }
DELETE /workspaces/{id}/locations/{work_area_id}
```

**Config and presets**
- Config responses carry a `version` that goes up on every change.
- `PATCH` merges the sections you send. A `KPI_WEIGHTS_NOT_100` failure or a KPI pointing at a
  report field that doesn't exist is a `422` naming the field. Every change is written to the audit log.
- Industry presets (#1) are defined on the backend. If a preset's wording or defaults look
  different from what the dashboard shows, the backend copy is the one being saved.

**`GET /me/config`**
- Returns `ETag`. Send it back as `If-None-Match` and an unchanged config answers `304` with no body.
- `me` has two fields beyond the spec: `title`, and `location_ids` (the supervisor's own locations).

**Deleting**
- `DELETE /workspaces/{id}` returns `409 WORKSPACE_HAS_PAYROLL` once any payroll is approved or paid.
- `DELETE /workspaces/{id}/locations/{work_area_id}` returns `409 LOCATION_IN_USE` while open tasks,
  active workers or a supervisor still use that location.

#### #1 List industry presets

**`GET /workforce/industries`** — as the admin

```json
// 200
{
  "data": [
    {
      "key": "construction",
      "label": "Construction",
      "description": "Sites, crews and measurable output such as blocks laid.",
      "config": /* WorkspaceConfig, shown in full under #7 */,
      "templates": [
        {
          "name": "Block laying",
          "unit": "blocks",
          "default_target": 500,
          "requires_review": true,
          "requires_evidence": true,
          "verification": "remote",
          "checklist": ["Mark out", "Mix mortar", "Lay courses"],
          "checklist_label": "Steps"
        },
        …
      ]
    },
    …
  ]
}
```

#### #2 List workspaces

**`GET /workforce/workspaces`** — as the admin

```json
// 200
{
  "data": [
    {
      "id": "ws_1",
      "name": "Acme Construction",
      "industry": "construction",
      "is_active": true,
      "supervisor_count": 0,
      "worker_count": 0,
      "created_at": "2026-12-23T21:09:25Z"
    }
  ]
}
```

#### #3 Create a workspace

**`POST /workforce/workspaces`** — as the admin

```json
{ "name": "Acme Construction", "industry": "construction" }
```

```json
// 201
{
  "id": "ws_1",
  "name": "Acme Construction",
  "industry": "construction",
  "is_active": true,
  "config": /* WorkspaceConfig, shown in full under #7 */,
  "templates": [
    {
      "id": "tpl_3",
      "name": "Site clean-up",
      "unit": "units",
      "default_target": 1.0,
      "requires_review": false,
      "requires_evidence": true,
      "verification": "automatic",
      "checklist": ["Clear debris", "Stack materials"],
      "checklist_label": "Steps"
    },
    …
  ],
  "created_at": "2026-12-23T21:09:25Z"
}
```

#### #4 Rename a workspace

**`PATCH /workforce/workspaces/{id}`** — as the admin

```json
{ "name": "Acme Building Projects" }
```

```json
// 200
{
  "id": "ws_1",
  "name": "Acme Building Projects",
  "industry": "construction",
  "is_active": true,
  "config": /* WorkspaceConfig, shown in full under #7 */,
  "templates": [{ "id": "tpl_3", … }, …],
  "created_at": "2026-12-23T21:09:25Z"
}
```

#### #5 Switch the active workspace

**`POST /workforce/workspaces/{id}/activate`** — as the admin

```json
// 200
{ "id": "ws_1", "is_active": true }
```

#### #6 Delete a workspace

**`DELETE /workforce/workspaces/{id}`** — as the admin

Shown here refused, because the workspace has approved payroll. A workspace with no approved
or paid payroll is deleted with `204` and no body.

```json
// 409
{
  "success": false,
  "message": "This workspace has approved payroll and cannot be deleted.",
  "code": "WORKSPACE_HAS_PAYROLL"
}
```

#### #7 Get the configuration

**`GET /workforce/workspaces/{id}/config`** — as the admin

```json
// 200
{
  "industry": "construction",
  "terms": {
    "location": "Site",
    "locations": "Sites",
    "supervisor": "Site Supervisor",
    "supervisors": "Site Supervisors",
    "worker": "Worker",
    "workers": "Workers",
    "task": "Task",
    "tasks": "Tasks"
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
      {
        "id": "fld_weather",
        "label": "Weather",
        "type": "select",
        "required": false,
        "options": ["Clear", "Rain", "Extreme heat"],
        "help": null
      },
      {
        "id": "fld_safety_briefing",
        "label": "Safety briefing held",
        "type": "yesno",
        "required": true,
        "options": null,
        "help": null
      },
      {
        "id": "fld_progress",
        "label": "Progress against plan",
        "type": "rating",
        "required": false,
        "options": null,
        "help": "1 = far behind, 5 = ahead"
      },
      …
    ]
  },
  "kpi": [
    {
      "id": "kpi_completion",
      "label": "Task completion",
      "description": "Due tasks completed ÷ due tasks.",
      "weight": 15.0,
      "enabled": true,
      "source": "system",
      "system_key": "completion_rate",
      "field_id": null,
      "direction": null,
      "target": null
    },
    …
  ],
  "pay": {
    "bonus_mode": "proportional",
    "min_score_for_bonus": 60.0,
    "tiers": [
      { "min_score": 90.0, "payout_percent": 100.0 },
      { "min_score": 75.0, "payout_percent": 75.0 },
      { "min_score": 60.0, "payout_percent": 50.0 }
    ]
  },
  "permissions": { "create_tasks": true, "reassign_tasks": false, "manage_team": true, "review_own_tasks": false },
  "version": 1
}
```

#### #8 Get my configuration (mobile)

**`GET /workforce/me/config`** — as the supervisor

```json
// 200
{
  "workspace_id": "ws_1",
  "version": 3,
  "config": /* WorkspaceConfig, shown in full under #7 */,
  "templates": [{ "id": "tpl_3", … }, …],
  "locations": [
    {
      "id": "wa_2",
      "source": "work_area",
      "name": "Ajah Yard",
      "address": null,
      "type": "site",
      "latitude": null,
      "longitude": null,
      "geofence_radius": null,
      "status": "active"
    },
    …
  ],
  "me": {
    "supervisor_id": "sup_1",
    "staff_id": "staff_4",
    "name": "Ibrahim Musa",
    "title": "Site Supervisor",
    "location_ids": ["wa_1"],
    "permissions": { "create_tasks": true, "reassign_tasks": false, "manage_team": true, "review_own_tasks": false }
  }
}
```

#### #9 Update the configuration

**`PATCH /workforce/workspaces/{id}/config`** — as the admin

```json
{
  "attendance": { "shift_start": "07:30", "grace_minutes": 10 },
  "verification": { "random_inspection_percent": 20 }
}
```

```json
// 200
{
  "attendance": { "shift_start": "07:30", "grace_minutes": 10 },
  "verification": { "random_inspection_percent": 20 },
  "version": 2,
  …
}
```

#### #10 List task templates

**`GET /workforce/workspaces/{id}/templates`** — as the admin

```json
// 200
{
  "data": [{ "id": "tpl_3", … }, …]
}
```

#### #11 Create a task template

**`POST /workforce/workspaces/{id}/templates`** — as the admin

```json
{
  "name": "Plastering",
  "unit": "sq m",
  "default_target": 80,
  "verification": "remote",
  "requires_review": true,
  "requires_evidence": true,
  "checklist": ["Prepare surface", "First coat", "Final coat"]
}
```

```json
// 201
{
  "id": "tpl_1",
  "name": "Plastering",
  "unit": "sq m",
  "default_target": 80.0,
  "requires_review": true,
  "requires_evidence": true,
  "verification": "remote",
  "checklist": ["Prepare surface", "First coat", "Final coat"],
  "checklist_label": null
}
```

#### #12 Update a task template

**`PUT /workforce/workspaces/{id}/templates/{template_id}`** — as the admin

```json
{
  "name": "Plastering (interior)",
  "unit": "sq m",
  "default_target": 100,
  "verification": "physical",
  "requires_review": true,
  "requires_evidence": true,
  "checklist": ["Prepare surface", "First coat", "Final coat"]
}
```

```json
// 200
{
  "id": "tpl_1",
  "name": "Plastering (interior)",
  "unit": "sq m",
  "default_target": 100.0,
  "requires_review": true,
  "requires_evidence": true,
  "verification": "physical",
  "checklist": ["Prepare surface", "First coat", "Final coat"],
  …
}
```

#### #13 Delete a task template

**`DELETE /workforce/workspaces/{id}/templates/{template_id}`** — as the admin

Response `204` with no body.

#### #14 List the workspace's locations

**`GET /workforce/workspaces/{id}/locations`** — as the admin

```json
// 200
{
  "data": [{ "id": "wa_2", "status": "active", … }, …]
}
```

#### #15 Link work areas to the workspace

**`POST /workforce/workspaces/{id}/locations`** — as the admin

```json
{ "work_area_ids": ["wa_1", "wa_2"] }
```

```json
// 201
{
  "data": [{ "id": "wa_2", "status": "active", … }, …]
}
```

#### #16 Unlink a work area

**`DELETE /workforce/workspaces/{id}/locations/{location_id}`** — as the admin

Response `204` with no body.

### Supervisors and team (#17–#29)

```http
GET    /supervisors/stats
GET    /supervisors?search=&status=&location_id=&page=1&limit=25
GET    /supervisors/available-staff?search=
POST   /supervisors
GET    /supervisors/{id}
PATCH  /supervisors/{id}
POST   /supervisors/{id}/invite
POST   /supervisors/{id}/team            { "staff_ids": [...] }
DELETE /supervisors/{id}/team/{staff_id}
GET    /workers?supervisor_id=&location_id=&status=&search=&page=1&limit=25
GET    /workers/{id}
PATCH  /workers/{id}
GET    /workers/{id}/performance?period=2026-12
```

**Adding a supervisor (#20)**
- Changes the staff member's role to `supervisor`, resets their permissions to the supervisor
  defaults, and takes them off any team they were on.
- If they have an email, they get an invite email.
- Adding the same person twice is `409 ALREADY_A_SUPERVISOR`.
- Status starts `invited` and becomes `active` on their first sign-in or first workforce request.

**Suspending** (`PATCH` with `"status": "suspended"`)
- The supervisor area answers `403 SUPERVISOR_SUSPENDED` to them.
- New work assigned to them is refused with `409 SUPERVISOR_SUSPENDED`.
- They can no longer check in or out (see "Suspended supervisors" below).
- If they are checked in at that moment, today's check-in is closed at the time of suspension.
  This is recorded in the audit log as "Checked out on suspension".
- Setting `"status": "active"` again lifts all of this.

**Suspended supervisors**

A suspended supervisor can't check in or out by any route:
- their own phone: `POST /attendance/check-in`, `POST /attendance/check-out`;
- a QR scan of their ID card, with or without a token;
- an office user checking them in or out on their behalf;
- the geofence auto check-in and auto check-out. Background pings skip them quietly.

Refusals are `403 SUPERVISOR_SUSPENDED`:

```json
{ "success": false, "code": "SUPERVISOR_SUSPENDED",
  "message": "Your account has been suspended, so you can't check in or out. Contact your admin." }
```

When someone else tries, the message is instead "This supervisor has been suspended, so they
can't be checked in or out."

**Admins** are the one exception: they can still check a suspended supervisor in or out to
correct the record.

To show the gate before the person taps:
- check `supervisor_status` in the login response;
- check `supervisor_status` / `can_check_in` on `GET /attendance/status/{staff_id}`.

**Assigning a team (#25)**
- Someone already on another team is moved.
- Repeating the same assignment changes nothing.

**Detail and list fields**
- `GET /supervisors/{id}` adds `location_names`, `worker_count`, `current_score`,
  `executed_split` and `team` to the spec's object.
- Workers carry `has_staff_record`. When it is `false`, that team entry can't be clocked in by QR.

#### #17 Supervisor stats (cards)

**`GET /workforce/supervisors/stats`** — as the admin

```json
// 200
{ "total": 2, "active": 1, "invited": 1, "suspended": 0, "average_score": null, "below_target": 0 }
```

#### #18 List supervisors

**`GET /workforce/supervisors`** — as the admin

```json
// 200
{
  "data": [
    {
      "id": "sup_2",
      "staff_id": "staff_5",
      "name": "Chioma Obi",
      "phone": "+2348031234568",
      "email": "chioma@acme.example",
      "employee_code": null,
      "title": "Site Supervisor",
      "location_ids": ["wa_1"],
      "fixed_pay": 110000.0,
      "max_bonus": 40000.0,
      "status": "invited",
      "invited_at": "2026-12-23T21:09:26Z",
      "activated_at": null,
      "created_at": "2026-12-23T21:09:26Z",
      "notes": null,
      "location_names": ["Lekki Site A"],
      "worker_count": 0,
      "current_score": null
    },
    …
  ],
  "meta": { "page": 1, "limit": 25, "total": 2, "total_pages": 1 }
}
```

#### #19 Staff who can become supervisors (picker)

**`GET /workforce/supervisors/available-staff?search=Ibrahim`** — as the admin

```json
// 200
{
  "data": [
    {
      "id": "staff_4",
      "full_name": "Ibrahim Musa",
      "email": "ibrahim@acme.example",
      "phone_number": "+2348031234567",
      "job_title": "Site Lead",
      "department": "Operations"
    }
  ]
}
```

#### #20 Add a supervisor

**`POST /workforce/supervisors`** — as the admin

```json
{
  "staff_id": "staff_4",
  "employee_code": "EMP-0042",
  "title": "Site Supervisor",
  "location_ids": ["wa_1"],
  "fixed_pay": 120000,
  "max_bonus": 50000,
  "notes": null
}
```

```json
// 201
{
  "id": "sup_1",
  "staff_id": "staff_4",
  "name": "Ibrahim Musa",
  "phone": "+2348031234567",
  "email": "ibrahim@acme.example",
  "employee_code": "EMP-0042",
  "title": "Site Supervisor",
  "location_ids": ["wa_1"],
  "fixed_pay": 120000.0,
  "max_bonus": 50000.0,
  "status": "invited",
  "invited_at": "2026-12-23T21:09:26Z",
  "activated_at": null,
  "created_at": "2026-12-23T21:09:26Z",
  "notes": null
}
```

#### #21 Get a supervisor

**`GET /workforce/supervisors/{id}`** — as the admin

```json
// 200
{
  "id": "sup_1",
  "staff_id": "staff_4",
  "name": "Ibrahim Musa",
  "phone": "+2348031234567",
  "email": "ibrahim@acme.example",
  "employee_code": "EMP-0042",
  "title": "Senior Site Supervisor",
  "location_ids": ["wa_1"],
  "fixed_pay": 120000.0,
  "max_bonus": 60000.0,
  "status": "active",
  "invited_at": "2026-12-23T21:09:26Z",
  "activated_at": "2026-12-23T21:09:26Z",
  "created_at": "2026-12-23T21:09:26Z",
  "notes": null,
  "location_names": ["Lekki Site A"],
  "worker_count": 4,
  "current_score": null,
  "team": [
    {
      "id": "wkr_1",
      "staff_id": "staff_8",
      "name": "Musa Ibrahim",
      "phone": "+2348020000001",
      "supervisor_id": "sup_1",
      "location_id": "wa_1",
      "status": "active",
      "kind": "field_worker",
      "has_staff_record": true,
      "added_by": "sup_1",
      "added_by_role": "supervisor"
    },
    …
  ],
  "executed_split": { "by_workers": 0, "by_supervisor": 0, "on_behalf": 0 }
}
```

#### #22 Update a supervisor

**`PATCH /workforce/supervisors/{id}`** — as the admin

```json
{ "title": "Senior Site Supervisor", "max_bonus": 60000 }
```

```json
// 200
{
  "id": "sup_1",
  "title": "Senior Site Supervisor",
  "max_bonus": 60000.0,
  "status": "active",
  "activated_at": "2026-12-23T21:09:26Z",
  …
}
```

#### #23 Send or re-send the app invite

**`POST /workforce/supervisors/{id}/invite`** — as the admin

```json
// 200
{ "id": "sup_2", "status": "invited", "invited_at": "2026-12-23T21:09:26Z" }
```

#### #24 Register a field worker (existing endpoint, with changes)

**`POST /staffs/{company_id}/create/{manager_id}`** — as the supervisor

```json
{
  "email": "",
  "full_name": "Musa Ibrahim",
  "phone_number": "+2348020000001",
  "job_title": "Mason",
  "department": "Operations"
}
```

```json
// 201
{
  "id": "staff_8",
  "full_name": "Musa Ibrahim",
  "email": null,
  "phone_number": "+2348020000001",
  "job_title": "Mason",
  "department": "Operations",
  "role": "field_worker",
  "company_id": "co_1",
  "created_at": "2026-12-23T21:09:26.544327",
  "qr_code": "iVBORw0KGgoA…",
  "manager_id": "staff_4"
}
```

#### #25 Assign staff to a supervisor's team

**`POST /workforce/supervisors/{id}/team`** — as the manager

```json
{ "staff_ids": ["staff_6", "staff_7"] }
```

```json
// 200
{
  "data": [
    {
      "id": "wkr_4",
      "staff_id": "staff_6",
      "name": "Kemi Adeyemi",
      "phone": "+2348031234569",
      "supervisor_id": "sup_1",
      "location_id": "wa_1",
      "status": "active",
      "kind": "staff",
      "has_staff_record": true,
      "added_by": "staff_3",
      "added_by_role": "admin"
    },
    …
  ]
}
```

#### #25b Remove a team member

**`DELETE /workforce/supervisors/{id}/team/{staff_id}`** — as the manager

```json
// 200
{ "staff_id": "staff_7", "supervisor_id": null }
```

#### #26 List workers

**`GET /workforce/workers`** — as the supervisor

```json
// 200
{
  "data": [{ "id": "wkr_2", "name": "Bola Ahmed", "status": "active", … }, …],
  "meta": { "page": 1, "limit": 25, "total": 4, "total_pages": 1 }
}
```

#### #27 Get a worker

**`GET /workforce/workers/{id}`** — as the supervisor

```json
// 200
{
  "id": "wkr_1",
  "staff_id": "staff_8",
  "name": "Musa Ibrahim",
  "phone": "+2348020000001",
  "supervisor_id": "sup_1",
  "location_id": "wa_1",
  "status": "active",
  "kind": "field_worker",
  "has_staff_record": true,
  "added_by": "sup_1",
  "added_by_role": "supervisor",
  "attendance_30d": { "days_expected": 1, "present": 0, "late": 0, "absent": 1 },
  "tasks_30d": { "assigned": 0, "completed": 0 }
}
```

#### #28 Update a worker

**`PATCH /workforce/workers/{id}`** — as the manager

```json
{ "location_id": "wa_1" }
```

```json
// 200
{
  "id": "wkr_1",
  "staff_id": "staff_8",
  "name": "Musa Ibrahim",
  "phone": "+2348020000001",
  "supervisor_id": "sup_1",
  "location_id": "wa_1",
  "status": "active",
  "kind": "field_worker",
  "has_staff_record": true,
  "added_by": "sup_1",
  "added_by_role": "supervisor"
}
```

#### #29 Worker performance

**`GET /workforce/workers/{id}/performance?period=2026-12`** — as the manager

```json
// 200
{
  "worker_id": "wkr_1",
  "period": "2026-12",
  "attendance": { "days_expected": 1, "present": 0, "late": 1, "absent": 0, "punctuality_rate": 0.0 },
  "tasks": { "assigned": 0, "completed": 0, "on_time": 0, "rework": 0 },
  "recent_tasks": []
}
```

### Attendance (#30–#34)

QR clock-in and check-out are covered under "Changes to endpoints you already use".

```http
POST /attendance/manual
GET  /attendance?date=2026-12-09&supervisor_id=&location_id=&worker_id=
GET  /attendance/range?from=2026-12-01&to=2026-12-09&supervisor_id=
```

**Manual attendance (#32)** needs a `reason` of at least 5 characters and at least one photo in
`evidence`.
- **Errors:**
  - reason or photo missing → `422 MANUAL_ENTRY_INCOMPLETE`;
  - the person already has a real clock-in that day → `409 ATTENDANCE_ALREADY_RECORDED`
    (a manual entry never overwrites a scan);
  - more than 50 manual entries by the same person in 24 hours → `429 RATE_LIMITED`.
- `"status": "present"` means "arrived". The server still decides present or late from `recorded_at`.
- Managers with `manage_workers` are notified when more than 20% of a team's marks in the last
  7 days are manual (at least 5 marks).

**Reading attendance (#33, #34)**
- `GET /attendance` returns the spec's `AttendanceMark` with `staff_id` and `worker_name` added.
- `status: null` means "waiting": no clock-in yet, and the deadline hasn't passed.
- `/attendance/range` covers at most 93 days.

#### #30 Supervisor scans a staff ID card (existing endpoint, with changes)

**`POST /clock-in/{company_id}/{staff_id}`** — as the supervisor, with `Idempotency-Key`

```json
{
  "recorded_at": "2026-12-23T21:07:27Z",
  "source": "id_card",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 9 }
}
```

```json
// 200
{
  "id": "att_1",
  "company_id": "co_1",
  "staff_id": "staff_8",
  "work_area_id": "wa_1",
  "attendance_date": "2026-12-23",
  "check_in_time": "2026-12-23T22:07:27",
  "check_out_time": null,
  "check_out_lat": null,
  "check_out_lng": null,
  "created_at": "2026-12-23T21:09:27",
  "updated_at": "2026-12-23T21:09:27",
  "status": "late",
  "source": "id_card",
  "site": "on_site",
  "message": "Clocked in"
}
```

#### Check in (self)

**`POST /attendance/check-in`** — as the supervisor, with `Idempotency-Key`

```json
{
  "staff_id": "staff_4",
  "company_id": "co_1",
  "work_area_id": "wa_1",
  "lat": 6.4474,
  "lng": 3.4723
}
```

```json
// 200
{
  "id": "att_2",
  "company_id": "co_1",
  "staff_id": "staff_4",
  "work_area_id": "wa_1",
  "attendance_date": "2026-12-23",
  "check_in_time": "2026-12-23T22:09:27.978441",
  "check_out_time": null,
  "check_out_lat": null,
  "check_out_lng": null,
  "created_at": "2026-12-23T21:09:27",
  "updated_at": "2026-12-23T21:09:27",
  "status": "late",
  "source": "self",
  "site": "on_site"
}
```

#### #31 Check out (existing endpoint)

**`POST /attendance/check-out`** — as the supervisor, with `Idempotency-Key`

```json
{ "company_id": "co_1", "staff_id": "staff_4", "lat": 6.4474, "lng": 3.4723 }
```

```json
// 200
{
  "id": "att_2",
  "company_id": "co_1",
  "staff_id": "staff_4",
  "check_out_time": "2026-12-23T22:09:28.095369",
  "check_out_lat": 6.4474,
  "check_out_lng": 3.4723,
  "updated_at": "2026-12-23T21:09:28",
  "status": "late",
  …
}
```

#### Attendance status

**`GET /attendance/status/{staff_id}`** — as the admin

```json
// 200
{
  "status": "CHECKED_OUT",
  "check_in_time": "2026-12-23T22:09:27.978441",
  "check_out_time": "2026-12-23T22:09:28.095369",
  "supervisor_status": "active"
}
```

#### #32 Manual attendance (the exception)

**`POST /workforce/attendance/manual`** — as the supervisor, with `Idempotency-Key`

```json
{
  "worker_id": "wkr_2",
  "date": "2026-12-23",
  "status": "present",
  "recorded_at": "2026-12-23T21:08:27Z",
  "reason": "Card reader on the gate is broken",
  "evidence": ["upl_1"],
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 12 }
}
```

```json
// 201
{
  "worker_id": "wkr_2",
  "staff_id": "staff_9",
  "worker_name": "Bola Ahmed",
  "date": "2026-12-23",
  "status": "late",
  "clock_in": "2026-12-23T21:08:27Z",
  "clock_out": null,
  "source": "manual",
  "reason": "Card reader on the gate is broken",
  "evidence": [
    {
      "id": "upl_1",
      "url": "https://res.cloudinary.com/…",
      "thumb_url": "https://res.cloudinary.com/…"
    }
  ],
  "marked_by": "staff_4",
  "site": "on_site"
}
```

#### #33 Read attendance for a day

**`GET /workforce/attendance?date=2026-12-23`** — as the supervisor

```json
// 200
{
  "data": [
    {
      "worker_id": "wkr_1",
      "staff_id": "staff_8",
      "worker_name": "Musa Ibrahim",
      "status": "late",
      "clock_in": "2026-12-23T21:07:27Z",
      "source": "id_card",
      "reason": null,
      "evidence": [],
      …
    },
    …
  ],
  "summary": {
    "assigned": 4,
    "present": 0,
    "late": 3,
    "absent": 1,
    "clocked_out": 0,
    "manual": 3,
    "not_reported": 0
  }
}
```

#### #34 Attendance summary over a range

**`GET /workforce/attendance/range?from=2026-12-23&to=2026-12-23&supervisor_id=sup_1`** — as the manager

```json
// 200
{
  "data": [{ "date": "2026-12-23", "assigned": 4, "present": 0, "late": 3, "absent": 1, "manual": 3 }]
}
```

#### Attendance status of a suspended supervisor

**`GET /attendance/status/{staff_id}`** — as the admin

```json
// 200
{
  "status": "NOT_CHECKED_IN",
  "supervisor_status": "suspended",
  "can_check_in": false,
  "message": "Your account has been suspended, so you can't check in or out. Contact your admin."
}
```

#### Check-in refused for a suspended supervisor

**`POST /attendance/check-in`** — as the suspended supervisor

```json
{
  "staff_id": "staff_5",
  "company_id": "co_1",
  "work_area_id": "wa_1",
  "lat": 6.4474,
  "lng": 3.4723
}
```

```json
// 403
{
  "success": false,
  "message": "Your account has been suspended, so you can't check in or out. Contact your admin.",
  "code": "SUPERVISOR_SUSPENDED"
}
```

### Tasks (#35–#47)

```http
GET    /tasks/stats?supervisor_id=&location_id=&period=2026-12
GET    /tasks?status=&supervisor_id=&worker_id=&created_by_role=&location_id=&priority=&due_from=&due_to=&overdue=&schedule_id=&search=&page=1&limit=25&sort=due_at:asc
GET    /tasks/{id}
POST   /tasks
PATCH  /tasks/{id}
POST   /tasks/{id}/status               { "status": "on_hold" | "in_progress" | "cancelled", "reason": "…" }
POST   /tasks/{id}/start
POST   /tasks/{id}/progress
POST   /tasks/{id}/checklist/{item_id}/toggle
POST   /tasks/{id}/submit
POST   /tasks/{id}/review
POST   /tasks/{id}/inspection
DELETE /tasks/{id}
```

**Creating (#38)**
- A supervisor creates tasks only for their own team (`403 NOT_YOUR_TEAM` otherwise), and only
  while `config.permissions.create_tasks` is on (`403 CREATE_TASKS_OFF`).
- An office user must give `supervisor_id`.
- The task records who created it and in which role.
- Tasks have a `code` such as `TSK-014`.
- The `Task` object adds `overdue` (boolean) and `workers` (`[{ "id", "name" }]`).

**Handing in (#44)**
- The response is the spec's `{ "task", "result", "automatic_check", "inspection_required" }`.
- `mode: "self"` is only for a worker with their own login. A supervisor must use `on_behalf`
  (with `executor_id`) or `supervisor_did`, each with a `reason`; sending `self` is a `422`.
- Only `in_progress` or `rework` tasks can be handed in (`409 TASK_NOT_SUBMITTABLE`).
- A repeat while the task is `under_review` or `completed` returns the existing result.

**Reviewing (#45) and inspecting (#46)**
- **Review:** `decision` is `approve` or `return`. Nobody approves their own work
  (`403 APPROVER_NOT_ALLOWED`).
- **Inspection:** `result` is `passed` or `failed`, and `failed` needs a `note`.
  - Whoever did or handed in the work can't inspect it (`403 CANNOT_INSPECT_OWN_WORK`).
  - Random inspections are picked by the task id, so the same task always gives the same answer.

**Workforce tasks in the staff task list (mobile)**

Workforce tasks are **not** added to the CRM `GET /tasks/{company_id}/{staff_id}/my-tasks`. Call
this second endpoint and merge the two lists:

```http
GET /workforce/my-tasks?include_closed=false
```
```json
{ "data": [ {
  "id": "…", "task_title": "Lay blocks, block B", "description": null,
  "date": "2026-12-09", "time": "16:00", "location": "Lekki Site A", "lat": 6.4474, "lng": 3.4723,
  "priority": "normal", "status": "ongoing",
  "workforce_status": "in_progress", "code": "TSK-014", "source": "workforce"
} ] }
```

- It returns the workforce tasks assigned to the signed-in person, in the CRM shape.
- `date` and `time` are the due time, in company time.
- `status` uses the CRM words: `assigned` → `pending`; `in_progress`, `on_hold`, `rework` and
  `under_review` → `ongoing`; `completed`; `cancelled`. `workforce_status` is the real status.
- When `source == "workforce"`, act through the workforce endpoints, not the CRM `PATCH`:
  - `POST /workforce/tasks/{id}/start`
  - `POST /workforce/tasks/{id}/progress`
  - `POST /workforce/tasks/{id}/checklist/{item_id}/toggle`
  - `POST /workforce/tasks/{id}/submit` with `mode: "self"`
- `GET /workforce/tasks/{id}` works for an assigned person.

#### #35 Task stats (cards)

**`GET /workforce/tasks/stats?period=2026-12`** — as the manager

```json
// 200
{
  "total": 2,
  "assigned": 0,
  "in_progress": 0,
  "on_hold": 1,
  "under_review": 0,
  "rework": 0,
  "completed": 1,
  "cancelled": 0,
  "overdue": 0
}
```

#### #36 List tasks

**`GET /workforce/tasks?status=completed,on_hold&limit=25`** — as the manager

```json
// 200
{
  "data": [
    {
      "id": "tsk_2",
      "code": "TSK-002",
      "title": "Fix scaffolding",
      "description": null,
      "template_id": null,
      "location_id": "wa_1",
      "supervisor_id": "sup_1",
      "worker_ids": ["wkr_1"],
      "workers": [{ "id": "wkr_1", "name": "Musa Ibrahim" }],
      "unit": null,
      "target_quantity": 0.0,
      "submitted_output": 0.0,
      "reviewed_output": 0.0,
      "approved_output": 0.0,
      "status": "on_hold",
      "priority": "normal",
      "requires_review": false,
      "requires_evidence": false,
      "verification": "automatic",
      "inspection_required": null,
      "starts_at": null,
      "due_at": "2026-12-24T15:00:00Z",
      "overdue": false,
      "checklist": [],
      "completion": null,
      "inspection": null,
      "rework_count": 0,
      "review_note": null,
      "completed_at": null,
      "created_at": "2026-12-23T21:09:29Z",
      "created_by": "staff_4",
      "created_by_name": "Ibrahim Musa",
      "created_by_role": "supervisor",
      "schedule_id": null,
      "occurrence_date": null,
      "progress_count": 0
    },
    …
  ],
  "meta": { "page": 1, "limit": 25, "total": 2, "total_pages": 1 }
}
```

#### #37 Get a task

**`GET /workforce/tasks/{id}`** — as the manager

```json
// 200
{
  "id": "tsk_1",
  "code": "TSK-001",
  "title": "Plaster block B, ground floor",
  "description": null,
  "template_id": "tpl_1",
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "worker_ids": ["wkr_4", "wkr_1"],
  "workers": [{ "id": "wkr_4", "name": "Kemi Adeyemi" }, { "id": "wkr_1", "name": "Musa Ibrahim" }],
  "unit": "sq m",
  "target_quantity": 100.0,
  "submitted_output": 0.0,
  "reviewed_output": 0.0,
  "approved_output": 0.0,
  "status": "assigned",
  "priority": "normal",
  "requires_review": true,
  "requires_evidence": true,
  "verification": "physical",
  "inspection_required": null,
  "starts_at": null,
  "due_at": "2026-12-24T15:00:00Z",
  "overdue": false,
  "checklist": [
    { "id": "chk_1", "label": "Prepare surface", "done": false, "done_at": null, "site": null },
    { "id": "chk_2", "label": "First coat", "done": false, "done_at": null, "site": null },
    { "id": "chk_3", "label": "Final coat", "done": false, "done_at": null, "site": null }
  ],
  "completion": null,
  "inspection": null,
  "rework_count": 0,
  "review_note": null,
  "completed_at": null,
  "created_at": "2026-12-23T21:09:28Z",
  "created_by": "staff_4",
  "created_by_name": "Ibrahim Musa",
  "created_by_role": "supervisor",
  "schedule_id": null,
  "occurrence_date": null,
  "progress": []
}
```

#### #38 Create a task

**`POST /workforce/tasks`** — as the supervisor, with `Idempotency-Key`

```json
{
  "title": "Plaster block B, ground floor",
  "template_id": "tpl_1",
  "location_id": "wa_1",
  "worker_ids": ["wkr_1", "wkr_4"],
  "unit": "sq m",
  "target_quantity": 100,
  "priority": "normal",
  "due_at": "2026-12-24T15:00:00Z"
}
```

```json
// 201
{
  "id": "tsk_1",
  "title": "Plaster block B, ground floor",
  "template_id": "tpl_1",
  "location_id": "wa_1",
  "worker_ids": ["wkr_4", "wkr_1"],
  "unit": "sq m",
  "target_quantity": 100.0,
  "status": "assigned",
  "priority": "normal",
  "due_at": "2026-12-24T15:00:00Z",
  …
}
```

#### #39 Edit a task

**`PATCH /workforce/tasks/{id}`** — as the manager

```json
{ "priority": "high", "description": "Use the new cement delivery" }
```

```json
// 200
{
  "id": "tsk_1",
  "description": "Use the new cement delivery",
  "status": "assigned",
  "priority": "high",
  …
}
```

#### #40 Hold, resume or cancel a task

**`POST /workforce/tasks/{id}/status`** — as the supervisor

```json
{ "status": "on_hold", "reason": "Waiting for scaffold clamps" }
```

```json
// 200
{
  "id": "tsk_2",
  "code": "TSK-002",
  "title": "Fix scaffolding",
  "description": null,
  "template_id": null,
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "worker_ids": ["wkr_1"],
  "workers": [{ "id": "wkr_1", "name": "Musa Ibrahim" }],
  "unit": null,
  "target_quantity": 0.0,
  "submitted_output": 0.0,
  "reviewed_output": 0.0,
  "approved_output": 0.0,
  "status": "on_hold",
  "priority": "normal",
  "requires_review": false,
  "requires_evidence": false,
  "verification": "automatic",
  "inspection_required": null,
  "starts_at": null,
  "due_at": "2026-12-24T15:00:00Z",
  "overdue": false,
  "checklist": [],
  "completion": null,
  "inspection": null,
  "rework_count": 0,
  "review_note": null,
  "completed_at": null,
  "created_at": "2026-12-23T21:09:29Z",
  "created_by": "staff_4",
  "created_by_name": "Ibrahim Musa",
  "created_by_role": "supervisor",
  "schedule_id": null,
  "occurrence_date": null,
  "progress": []
}
```

#### #41 Start a task

**`POST /workforce/tasks/{id}/start`** — as the supervisor, with `Idempotency-Key`

```json
// 200
{
  "id": "tsk_1",
  "code": "TSK-001",
  "title": "Plaster block B, ground floor",
  "description": "Use the new cement delivery",
  "template_id": "tpl_1",
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "worker_ids": ["wkr_4", "wkr_1"],
  "workers": [{ "id": "wkr_4", "name": "Kemi Adeyemi" }, { "id": "wkr_1", "name": "Musa Ibrahim" }],
  "unit": "sq m",
  "target_quantity": 100.0,
  "submitted_output": 0.0,
  "reviewed_output": 0.0,
  "approved_output": 0.0,
  "status": "in_progress",
  "priority": "high",
  "requires_review": true,
  "requires_evidence": true,
  "verification": "physical",
  "inspection_required": null,
  "starts_at": null,
  "due_at": "2026-12-24T15:00:00Z",
  "overdue": false,
  "checklist": [
    { "id": "chk_1", "label": "Prepare surface", "done": false, "done_at": null, "site": null },
    { "id": "chk_2", "label": "First coat", "done": false, "done_at": null, "site": null },
    { "id": "chk_3", "label": "Final coat", "done": false, "done_at": null, "site": null }
  ],
  "completion": null,
  "inspection": null,
  "rework_count": 0,
  "review_note": null,
  "completed_at": null,
  "created_at": "2026-12-23T21:09:28Z",
  "created_by": "staff_4",
  "created_by_name": "Ibrahim Musa",
  "created_by_role": "supervisor",
  "schedule_id": null,
  "occurrence_date": null,
  "progress": []
}
```

#### #42 Log progress

**`POST /workforce/tasks/{id}/progress`** — as the supervisor, with `Idempotency-Key`

```json
{
  "increment": 60,
  "note": "Morning shift",
  "evidence": ["upl_3"],
  "recorded_at": "2026-12-23T21:09:27Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 8 }
}
```

```json
// 201
{
  "entry": {
    "id": "prg_1",
    "increment": 60.0,
    "cumulative": 60.0,
    "created_at": "2026-12-23T21:09:27Z",
    "recorded_by": "Ibrahim Musa",
    "source": "mobile",
    "note": "Morning shift",
    "evidence": [
      {
        "id": "upl_3",
        "url": "https://res.cloudinary.com/…",
        "thumb_url": "https://res.cloudinary.com/…"
      }
    ],
    "site": "on_site",
    "distance_m": 0
  },
  "submitted_output": 60.0,
  "status": "in_progress"
}
```

#### #43 Tick a checklist item

**`POST /workforce/tasks/{id}/checklist/{item_id}/toggle`** — as the supervisor, with `Idempotency-Key`

```json
{
  "done": true,
  "recorded_at": "2026-12-23T21:09:27Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 10 }
}
```

```json
// 200
{
  "id": "chk_1",
  "label": "Prepare surface",
  "done": true,
  "done_at": "2026-12-23T21:09:27Z",
  "site": "on_site"
}
```

#### #44 Hand in finished work

**`POST /workforce/tasks/{id}/submit`** — as the supervisor, with `Idempotency-Key`

```json
{
  "mode": "on_behalf",
  "reason": "Musa's phone is damaged",
  "executor_id": "wkr_1",
  "recorded_at": "2026-12-23T21:09:27Z"
}
```

```json
// 200
{
  "task": {
    "id": "tsk_1",
    "submitted_output": 100.0,
    "status": "under_review",
    "inspection_required": "physical",
    "checklist": [
      {
        "id": "chk_1",
        "label": "Prepare surface",
        "done": true,
        "done_at": "2026-12-23T21:09:27Z",
        "site": "on_site"
      },
      {
        "id": "chk_2",
        "label": "First coat",
        "done": true,
        "done_at": "2026-12-23T21:09:29Z",
        "site": "unknown"
      },
      {
        "id": "chk_3",
        "label": "Final coat",
        "done": true,
        "done_at": "2026-12-23T21:09:29Z",
        "site": "unknown"
      }
    ],
    "completion": {
      "mode": "on_behalf",
      "executor_id": "wkr_1",
      "executor_staff_id": "staff_8",
      "executor_name": "Musa Ibrahim",
      "executor_role": "worker",
      "submitted_by_id": "sup_1",
      "submitted_by_staff_id": "staff_4",
      "submitted_by_name": "Ibrahim Musa",
      "submitted_at": "2026-12-23T21:09:27Z",
      "reason": "Musa's phone is damaged",
      "approved_by_id": null,
      "approved_by_name": null,
      "approved_at": null
    },
    "progress": [
      {
        "id": "prg_1",
        "increment": 60.0,
        "cumulative": 60.0,
        "created_at": "2026-12-23T21:09:27Z",
        "recorded_by": "Ibrahim Musa",
        "source": "mobile",
        "note": "Morning shift",
        "evidence": [
          {
            "id": "upl_3",
            "url": "https://res.cloudinary.com/…",
            "thumb_url": "https://res.cloudinary.com/…"
          }
        ],
        "site": "on_site",
        "distance_m": 0.0
      },
      …
    ],
    …
  },
  "result": "review",
  "automatic_check": null,
  "inspection_required": "physical"
}
```

#### #45 Approve or return submitted work

**`POST /workforce/tasks/{id}/review`** — as the manager

```json
{ "decision": "approve", "approved_output": 100, "note": "Good work" }
```

```json
// 200
{
  "id": "tsk_1",
  "reviewed_output": 100.0,
  "approved_output": 100.0,
  "status": "completed",
  "completion": {
    "mode": "on_behalf",
    "executor_id": "wkr_1",
    "executor_staff_id": "staff_8",
    "executor_name": "Musa Ibrahim",
    "executor_role": "worker",
    "submitted_by_id": "sup_1",
    "submitted_by_staff_id": "staff_4",
    "submitted_by_name": "Ibrahim Musa",
    "submitted_at": "2026-12-23T21:09:27Z",
    "reason": "Musa's phone is damaged",
    "approved_by_id": "staff_3",
    "approved_by_name": "Grace Eze",
    "approved_at": "2026-12-23T21:09:29Z"
  },
  "inspection": {
    "reason": "physical",
    "inspector_id": "staff_3",
    "inspector_name": "Grace Eze",
    "done_at": "2026-12-23T21:09:27Z",
    "result": "passed",
    "note": "Even finish, no cracks",
    "site": "on_site",
    "distance_m": 0,
    "flagged_off_site": false
  },
  "review_note": "Good work",
  "completed_at": "2026-12-23T21:09:29Z",
  …
}
```

#### #46 Record a site inspection

**`POST /workforce/tasks/{id}/inspection`** — as the manager

```json
{
  "result": "passed",
  "note": "Even finish, no cracks",
  "recorded_at": "2026-12-23T21:09:27Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 11 }
}
```

```json
// 200
{
  "reason": "physical",
  "inspector_id": "staff_3",
  "inspector_name": "Grace Eze",
  "done_at": "2026-12-23T21:09:27Z",
  "result": "passed",
  "note": "Even finish, no cracks",
  "site": "on_site",
  "distance_m": 0,
  "flagged_off_site": false
}
```

#### #47 Delete a task

**`DELETE /workforce/tasks/{id}`** — as the manager

Response `204` with no body.

#### My workforce tasks (CRM shape)

**`GET /workforce/my-tasks?include_closed=true`** — as the team member with a login

```json
// 200
{
  "data": [
    {
      "id": "tsk_1",
      "task_title": "Plaster block B, ground floor",
      "description": "Use the new cement delivery",
      "date": "2026-12-24",
      "time": "16:00",
      "location": "Lekki Site A",
      "lat": 6.4474,
      "lng": 3.4723,
      "priority": "high",
      "status": "completed",
      "workforce_status": "completed",
      "code": "TSK-001",
      "source": "workforce"
    }
  ]
}
```

### Routines (#48–#52)

```http
GET    /routines?supervisor_id=&location_id=&active=
POST   /routines
PATCH  /routines/{id}
DELETE /routines/{id}
POST   /routines/generate?date=2026-12-09      → { "created": 3, "date": "2026-12-09" }
```

- `due_hour` must be after `start_hour`. `PATCH` re-checks the whole routine after merging, so
  moving `start_hour` past the existing `due_hour` is a `422`.
- The server creates each day's tasks by itself, every 15 minutes, for "today" in company time.
  `POST /routines/generate` does the same on demand.
- A routine never creates the same day's task twice, however often either runs.

#### #48 List routines

**`GET /workforce/routines?supervisor_id=sup_1`** — as the manager

```json
// 200
{
  "data": [
    {
      "id": "rtn_1",
      "title": "Morning site sweep",
      "template_id": null,
      "location_id": "wa_1",
      "supervisor_id": "sup_1",
      "worker_ids": ["wkr_3"],
      "days": [0, 1, 2, 3, 4, 5, 6],
      "start_hour": 7,
      "due_hour": 9,
      "target": 1.0,
      "unit": "units",
      "active": true,
      "created_at": "2026-12-23T21:09:29Z"
    }
  ]
}
```

#### #49 Create a routine

**`POST /workforce/routines`** — as the manager

```json
{
  "title": "Morning site sweep",
  "template_id": null,
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "worker_ids": ["wkr_3"],
  "days": [1, 2, 3, 4, 5, 6, 0],
  "start_hour": 7,
  "due_hour": 9,
  "target": 1,
  "unit": "units",
  "active": true
}
```

```json
// 201
{
  "id": "rtn_1",
  "title": "Morning site sweep",
  "template_id": null,
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "worker_ids": ["wkr_3"],
  "days": [0, 1, 2, 3, 4, 5, 6],
  "start_hour": 7,
  "due_hour": 9,
  "target": 1.0,
  "unit": "units",
  "active": true,
  …
}
```

#### #50 Edit or pause a routine

**`PATCH /workforce/routines/{id}`** — as the manager

```json
{ "active": false }
```

```json
// 200
{ "id": "rtn_1", "active": false, … }
```

#### #51 Delete a routine

**`DELETE /workforce/routines/{id}`** — as the manager

Response `204` with no body.

#### #52 Generate today's tasks now

**`POST /workforce/routines/generate?date=2026-12-23`** — as the manager

```json
// 200
{ "created": 1, "date": "2026-12-23" }
```

### Daily reports (#53–#57)

```http
POST /reports
GET  /reports?supervisor_id=&location_id=&from=&to=&review_status=&page=1&limit=25
GET  /reports/today                     → { "report": {…} | null, "due": true, "cutoff_at": "…Z" }
GET  /reports/{id}
POST /reports/{id}/review               { "decision": "approved" | "returned", "note": "…" }
```

**Filing (#53)**
- Only a supervisor can file a report (`403 NOT_A_SUPERVISOR` for anyone else).
- The attendance inside a report is taken from the real marks. Any `attendance` the app sends is ignored.
- Answers are type-checked against `config.report.fields`, and photo answers take upload ids
  like `evidence`.
- **`ATTENDANCE_INCOMPLETE` (422)** only happens before the attendance deadline, while someone on
  the team is still "waiting". After the deadline they count as absent and the report goes through.
- **A second report for the same day** is `409 REPORT_ALREADY_FILED`, unless the first one was
  returned. Re-filing a returned report replaces it.

**Late reports**
- A report is late (`is_late: true`, a field the spec doesn't have) when `recorded_at` is after
  `HH:59:59` of `cutoff_hour`, company time.
- After the cutoff, a supervisor with no report gets a `report_missing` notification, and so do
  people with `review_reports`.

**Reviewing (#57)**
- Needs `review_reports`.
- `returned` needs a `note` of at least 5 characters, and the supervisor is notified.

#### #53 File a daily report

**`POST /workforce/reports`** — as the supervisor, with `Idempotency-Key`

```json
{
  "report_date": "2026-12-23",
  "location_id": "wa_1",
  "answers": {
    "fld_weather": "Clear",
    "fld_safety_briefing": true,
    "fld_progress": 4,
    "fld_materials": "Ground floor plastering done; first floor starts tomorrow.",
    "fld_photo": ["upl_5"]
  },
  "recorded_at": "2026-12-23T21:09:27Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 14 }
}
```

```json
// 201
{
  "id": "rpt_1",
  "supervisor_id": "sup_1",
  "location_id": "wa_1",
  "report_date": "2026-12-23",
  "workers_assigned": 4,
  "workers_present": 3,
  "attendance": [
    {
      "worker_id": "wkr_1",
      "worker_name": "Musa Ibrahim",
      "status": "late",
      "clock_in": "2026-12-23T21:07:27Z",
      "clock_out": null,
      "source": "id_card"
    },
    {
      "worker_id": "wkr_2",
      "worker_name": "Bola Ahmed",
      "status": "late",
      "clock_in": "2026-12-23T21:08:27Z",
      "clock_out": null,
      "source": "manual"
    },
    {
      "worker_id": "wkr_3",
      "worker_name": "Chidi Nwosu",
      "status": "absent",
      "clock_in": null,
      "clock_out": null,
      "source": "manual"
    },
    …
  ],
  "site": "on_site",
  "distance_m": 0,
  "answers": {
    "fld_weather": "Clear",
    "fld_safety_briefing": true,
    "fld_progress": 4,
    "fld_materials": "Ground floor plastering done; first floor starts tomorrow.",
    "fld_photo": [
      {
        "id": "upl_5",
        "url": "https://res.cloudinary.com/…",
        "thumb_url": "https://res.cloudinary.com/…"
      }
    ]
  },
  "submitted_at": "2026-12-23T21:09:27Z",
  "is_late": true,
  "source": "mobile",
  "review_status": "submitted",
  "review_note": null,
  "reviewed_at": null
}
```

#### #54 List reports

**`GET /workforce/reports?from=2026-12-23&to=2026-12-23`** — as the manager

```json
// 200
{
  "data": [{ "id": "rpt_1", … }],
  "meta": { "page": 1, "limit": 25, "total": 1, "total_pages": 1 }
}
```

#### #55 Today's report (mobile Home)

**`GET /workforce/reports/today`** — as the supervisor

```json
// 200
{
  "report": { "id": "rpt_1", … },
  "due": false,
  "cutoff_at": "2026-12-23T19:59:59Z"
}
```

#### #56 Get a report

**`GET /workforce/reports/{id}`** — as the manager

```json
// 200
{ "id": "rpt_1", … }
```

#### #57 Review a report (web)

**`POST /workforce/reports/{id}/review`** — as the manager

```json
{ "decision": "returned", "note": "Add the number of bags used" }
```

```json
// 200
{
  "id": "rpt_1",
  "review_status": "returned",
  "review_note": "Add the number of bags used",
  "reviewed_at": "2026-12-23T21:09:30Z",
  …
}
```

### Incidents (#58–#64)

```http
GET   /incidents/stats?period=2026-12&supervisor_id=
GET   /incidents?status=&severity=&type=&supervisor_id=&location_id=&from=&to=&page=1&limit=25
POST  /incidents
GET   /incidents/{id}
PATCH /incidents/{id}
POST  /incidents/{id}/updates           { "text": "…", "recorded_at": "…" }
POST  /incidents/{id}/close             { "resolution": "…" }
```

**Reporting (#60)**
- `type` must be one of `config.incident_types`.
- Incidents get a code such as `INC-003`.
- A supervisor's incident is filed under them automatically. Office users (`manage_incidents`)
  may pass `supervisor_id` to file on a supervisor's behalf.
- Critical incidents notify everyone with `manage_incidents`.

**Following up and closing**
- The first follow-up note moves `open` → `investigating`.
- Closing needs a `resolution` of at least 5 characters.
- A closed incident can only be edited by an admin (`409 INCIDENT_CLOSED` for others), and takes
  no more notes.
- **Editing (#62)** needs `manage_incidents`. It can change `type`, `severity`, `owner_id`,
  `title`, `description`, and `status` (`open` / `investigating`).

#### #58 Incident stats (cards)

**`GET /workforce/incidents/stats?period=2026-12`** — as the manager

```json
// 200
{
  "total": 1,
  "open": 0,
  "investigating": 0,
  "closed": 1,
  "critical_open": 0,
  "by_type": [{ "type": "Safety incident", "count": 1 }]
}
```

#### #59 List incidents

**`GET /workforce/incidents?status=closed`** — as the manager

```json
// 200
{
  "data": [
    {
      "id": "inc_1",
      "code": "INC-001",
      "type": "Safety incident",
      "severity": "high",
      "title": "Scaffold collapse on block B",
      "description": "Two planks gave way; nobody hurt.",
      "evidence": [
        {
          "id": "upl_6",
          "url": "https://res.cloudinary.com/…",
          "thumb_url": "https://res.cloudinary.com/…"
        }
      ],
      "location_id": "wa_1",
      "supervisor_id": "sup_1",
      "reported_at": "2026-12-23T21:09:27Z",
      "reported_by": "Ibrahim Musa",
      "source": "mobile",
      "status": "closed",
      "owner_id": "staff_3",
      "resolution": "Scaffold rebuilt and inspected by safety officer",
      "closed_at": "2026-12-23T21:09:30Z",
      "site": "on_site"
    }
  ],
  "meta": { "page": 1, "limit": 25, "total": 1, "total_pages": 1 }
}
```

#### #60 Report an incident

**`POST /workforce/incidents`** — as the supervisor, with `Idempotency-Key`

```json
{
  "type": "Safety incident",
  "severity": "critical",
  "title": "Scaffold collapse on block B",
  "description": "Two planks gave way; nobody hurt.",
  "evidence": ["upl_6"],
  "location_id": "wa_1",
  "recorded_at": "2026-12-23T21:09:27Z",
  "gps": { "lat": 6.4474, "lng": 3.4723, "accuracy_m": 11 }
}
```

```json
// 201
{
  "id": "inc_1",
  "code": "INC-001",
  "type": "Safety incident",
  "severity": "critical",
  "title": "Scaffold collapse on block B",
  "description": "Two planks gave way; nobody hurt.",
  "evidence": [
    {
      "id": "upl_6",
      "url": "https://res.cloudinary.com/…",
      "thumb_url": "https://res.cloudinary.com/…"
    }
  ],
  "location_id": "wa_1",
  "supervisor_id": "sup_1",
  "reported_at": "2026-12-23T21:09:27Z",
  "reported_by": "Ibrahim Musa",
  "source": "mobile",
  "status": "open",
  "owner_id": "sup_1",
  "resolution": null,
  "closed_at": null,
  "site": "on_site",
  "updates": []
}
```

#### #61 Get an incident

**`GET /workforce/incidents/{id}`** — as the manager

```json
// 200
{
  "id": "inc_1",
  "severity": "high",
  "status": "investigating",
  "owner_id": "staff_3",
  "updates": [
    {
      "id": "upd_1",
      "at": "2026-12-23T21:09:27Z",
      "text": "Area cordoned off, planks replaced",
      "by": "Ibrahim Musa"
    }
  ],
  …
}
```

#### #62 Edit an incident (web)

**`PATCH /workforce/incidents/{id}`** — as the manager

```json
{ "severity": "high", "owner_id": "staff_3" }
```

```json
// 200
{ "id": "inc_1", "severity": "high", "status": "investigating", "owner_id": "staff_3", … }
```

#### #63 Add a follow-up note

**`POST /workforce/incidents/{id}/updates`** — as the supervisor, with `Idempotency-Key`

```json
{ "text": "Area cordoned off, planks replaced", "recorded_at": "2026-12-23T21:09:27Z" }
```

```json
// 201
{ "id": "upd_1", "at": "2026-12-23T21:09:27Z", "text": "Area cordoned off, planks replaced" }
```

#### #64 Close an incident

**`POST /workforce/incidents/{id}/close`** — as the manager, with `Idempotency-Key`

```json
{ "resolution": "Scaffold rebuilt and inspected by safety officer" }
```

```json
// 200
{
  "id": "inc_1",
  "status": "closed",
  "resolution": "Scaffold rebuilt and inspected by safety officer",
  "closed_at": "2026-12-23T21:09:30Z",
  …
}
```

### KPI (#65–#68)

```http
GET /kpi?supervisor_id={id|me}&period=2026-12
GET /kpi/team?period=2026-12
GET /kpi/history?supervisor_id={id|me}&from=2026-07&to=2026-12
PUT /kpi/manual-scores
```

- `supervisor_id=me` only works for a supervisor, who always gets their own score anyway. For
  office users `me` is a `404`; pass a real id.
- `GET /kpi` adds `locked`. It is `true` once that month's payroll is approved or paid; the score
  is then frozen, and `PUT /kpi/manual-scores` for that month is `409 PERIOD_LOCKED`.
- `estimate` uses the same bonus rule as payroll, so the phone and payroll always agree.

#### #65 Get a supervisor's score

**`GET /workforce/kpi?supervisor_id=me&period=2026-12`** — as the supervisor

```json
// 200
{
  "supervisor_id": "sup_1",
  "period": "2026-12",
  "score": 69.3,
  "eligible_weight": 75.0,
  "components": [
    {
      "metric_id": "kpi_completion",
      "label": "Task completion",
      "source": "system",
      "weight": 5.0,
      "achievement": 50.0,
      "evidence_count": 2,
      "detail": "1 of 2 due tasks completed.",
      "weighted_score": 3.3
    },
    {
      "metric_id": "kpi_on_time",
      "label": "On-time delivery",
      "weight": 15.0,
      "detail": "1 of 2 due tasks completed on time.",
      "weighted_score": 10.0,
      …
    },
    {
      "metric_id": "kpi_output",
      "label": "Output against target",
      "achievement": 100.0,
      "evidence_count": 1,
      "detail": "Average output 100% of target across 1 started tasks.",
      "weighted_score": 20.0,
      …
    },
    …
  ],
  "locked": false,
  "estimate": { "fixed_pay": 120000.0, "bonus": 41580.0, "projected_net": 161580.0 }
}
```

#### #66 Scores for every supervisor

**`GET /workforce/kpi/team?period=2026-12`** — as the manager

```json
// 200
{
  "data": [
    {
      "supervisor_id": "sup_1",
      "name": "Ibrahim Musa",
      "score": 69.3,
      "eligible_weight": 75.0,
      "executed_split": { "by_workers": 0, "by_supervisor": 0, "on_behalf": 1 },
      "rank": 1
    },
    …
  ]
}
```

#### #67 Score history

**`GET /workforce/kpi/history?supervisor_id=sup_1&from=2026-12&to=2026-12`** — as the manager

```json
// 200
{
  "data": [{ "period": "2026-12", "score": 69.3 }]
}
```

#### #68 Enter a manual KPI score (web)

**`PUT /workforce/kpi/manual-scores`** — as the manager

```json
{
  "supervisor_id": "sup_1",
  "metric_id": "kpi_site_inspection",
  "period": "2026-12",
  "score": 80,
  "note": "Strong safety culture this month"
}
```

```json
// 200
{
  "id": "ms_1",
  "supervisor_id": "sup_1",
  "metric_id": "kpi_site_inspection",
  "period": "2026-12",
  "score": 80.0,
  "note": "Strong safety culture this month",
  "recorded_at": "2026-12-23T21:09:31Z"
}
```

### Payroll (#69–#78)

```http
GET    /payroll?period=2026-12&status=&supervisor_id=&page=1&limit=25
POST   /payroll/generate                { "period": "2026-12" }   → { "created": 6, "period": "2026-12" }
GET    /payroll/{id}
POST   /payroll/{id}/recalculate
PATCH  /payroll/{id}
POST   /payroll/{id}/items              { "kind": "allowances" | "deductions", "label": "…", "amount": 5000 }
DELETE /payroll/{id}/items/{item_id}
POST   /payroll/approve                 { "ids": [...] }          → { "approved": [...], "skipped": [{ "id", "reason" }] }
POST   /payroll/{id}/paid               { "reference": "TRX-1", "paid_at": "…" }
POST   /payroll/{id}/reopen             { "reason": "…" }         (not in the spec, see below)
GET    /payroll/{id}/payslip
```

**Generating and reading**
- `generate` creates one record per active supervisor for the month. Running it again creates
  nothing twice.
- Pending records are recalculated from current data every time they are read.
- `PayrollRecord` adds `supervisor_name` and `bonus_overridden`.

**Approving and paying**
- **Whoever edited a pending record cannot approve it.** That covers editing (#73) and adding or
  removing items (#74, #75). Their approval is `403 APPROVER_NOT_ALLOWED`, and someone else with
  `approve_payroll` has to approve it.
- Approved and paid records are locked: their amounts, items and KPI snapshot can't change.
- `paid` needs an approved record (`409 PAYROLL_NOT_APPROVED`). Repeating it returns the paid
  record. It only records a payment made elsewhere; no money moves.

**Reopening** (`POST /payroll/{id}/reopen`) is the "audited admin reversal" the spec mentions.
- Admins only. `reason` needs at least 5 characters.
- An `approved` record goes back to `pending`: amounts can change again, the KPI month unlocks,
  and the supervisor is notified.
- A `paid` record can't be reopened (`409 PAYROLL_PAID`); correct it in the next period.

**Payslip**
- Send `Accept: application/pdf` for the PDF. Without it you get the `PayrollRecord` JSON.
- A supervisor can only read their own.

#### #69 List payroll records

**`GET /workforce/payroll?period=2026-12`** — as the admin

```json
// 200
{
  "data": [
    {
      "id": "pay_1",
      "supervisor_id": "sup_1",
      "supervisor_name": "Ibrahim Musa",
      "period": "2026-12",
      "fixed_pay": 120000.0,
      "max_bonus": 60000.0,
      "kpi_score": 70.6,
      "bonus": 42360.0,
      "bonus_overridden": false,
      "allowances": [],
      "deductions": [],
      "net_pay": 162360.0,
      "status": "pending",
      "created_at": "2026-12-23T21:09:31Z",
      "approved_at": null,
      "paid_at": null,
      "payment_reference": null
    }
  ],
  "summary": {
    "count": 1,
    "pending": 1,
    "approved": 0,
    "paid": 0,
    "total_net": 162360.0,
    "total_bonus": 42360.0
  },
  "meta": { "page": 1, "limit": 25, "total": 1, "total_pages": 1 }
}
```

#### #70 Generate the month's payroll

**`POST /workforce/payroll/generate`** — as the admin

```json
{ "period": "2026-12" }
```

```json
// 201
{ "created": 1, "period": "2026-12" }
```

#### #71 Get a payroll record

**`GET /workforce/payroll/{id}`** — as the admin

```json
// 200
{ "id": "pay_1", "status": "pending", … }
```

#### #72 Recalculate from current data

**`POST /workforce/payroll/{id}/recalculate`** — as the admin

```json
// 200
{ "id": "pay_1", "status": "pending", … }
```

#### #73 Edit a payroll record

**`PATCH /workforce/payroll/{id}`** — as the admin

```json
{ "fixed_pay": 125000, "max_bonus": 60000, "bonus": 45000 }
```

```json
// 200
{
  "id": "pay_1",
  "fixed_pay": 125000.0,
  "max_bonus": 60000.0,
  "bonus": 45000.0,
  "bonus_overridden": true,
  "net_pay": 170000.0,
  "status": "pending",
  …
}
```

#### #74 Add an allowance or deduction

**`POST /workforce/payroll/{id}/items`** — as the admin

```json
{ "kind": "allowances", "label": "Transport", "amount": 15000 }
```

```json
// 201
{
  "id": "pay_1",
  "allowances": [{ "id": "itm_1", "label": "Transport", "amount": 15000.0 }],
  "net_pay": 185000.0,
  "status": "pending",
  …
}
```

#### #75 Remove an allowance or deduction

**`DELETE /workforce/payroll/{id}/items/{item_id}`** — as the admin

```json
// 200
{ "id": "pay_1", "status": "pending", … }
```

#### #76 Approve payroll

**`POST /workforce/payroll/approve`** — as the second admin

```json
{ "ids": ["pay_1"] }
```

```json
// 200
{ "approved": ["pay_1"], "skipped": [] }
```

#### Reopen an approved payroll record

**`POST /workforce/payroll/{id}/reopen`** — as the second admin

```json
{ "reason": "Transport allowance should be 20,000" }
```

```json
// 200
{ "id": "pay_1", "status": "pending", … }
```

#### #77 Mark paid

**`POST /workforce/payroll/{id}/paid`** — as the second admin

```json
{ "reference": "GTB-TRF-88213", "paid_at": "2026-12-23T21:09:27Z" }
```

```json
// 200
{
  "id": "pay_1",
  "status": "paid",
  "approved_at": "2026-12-23T21:09:32Z",
  "paid_at": "2026-12-23T21:09:27Z",
  "payment_reference": "GTB-TRF-88213",
  …
}
```

#### #78 Payslip

**`GET /workforce/payroll/{id}/payslip`** — as the supervisor

```json
// 200
{ "id": "pay_1", "status": "paid", … }
```

### Photos (#79)

**`POST /uploads`** is `multipart/form-data`:
- `file` (required): JPEG, PNG or HEIC, at most 10 MB.
- `purpose` (required): one of `task_progress`, `manual_attendance`, `report`, `incident`, `inspection`.

```json
// 201
{ "id": "…", "url": "https://…", "thumb_url": "https://…", "content_type": "image/jpeg",
  "size_bytes": 184233, "captured_at": "2026-12-09T08:15:00Z", "created_at": "2026-12-09T08:16:02Z" }
```

**Using the photo**
- Put the `id` in `evidence: [...]`, or in a report's photo answer. Unknown or deleted ids are a
  `422` naming the field.
- A photo never attached to anything is deleted after 7 days.

**What comes back**
- `captured_at` is read from the photo's EXIF when present. The EXIF GPS is stored on the server
  but not returned.
- `url` and `thumb_url` (320×320) are **private signed links**. Use them exactly as given: the
  signature is part of the path, and an edited link is refused.
- Every photo is delivered as JPEG, including HEIC uploads.
- `evidence` arrays in all other responses are `[{ "id", "url", "thumb_url" }]`.

**Errors:** `413 FILE_TOO_LARGE`, `415 UNSUPPORTED_FILE`, or `503 UPLOADS_UNAVAILABLE` when photo
storage is not available.

#### #79 Upload a photo

**`POST /workforce/uploads`** — as the supervisor, with `Idempotency-Key`

Request (`multipart/form-data`):
```
file: <the photo, multipart/form-data>
purpose: manual_attendance
```

```json
// 201
{
  "id": "upl_1",
  "url": "https://res.cloudinary.com/…",
  "thumb_url": "https://res.cloudinary.com/…",
  "content_type": "image/jpeg",
  "size_bytes": 676,
  "captured_at": null,
  "created_at": "2026-12-23T21:09:28Z"
}
```

### Overview, notifications and push (#80–#83)

```http
GET  /overview?period=2026-12
GET  /notifications?unread=true&page=1&limit=25
POST /notifications/{id}/read
POST /devices                           { "token": "<FCM token>", "platform": "android" | "ios" | "web" }
```

**Registering the phone**
- Call `POST /devices` after every sign-in, and again whenever FCM issues a new token.
- A token registered by a different user moves to that user, so a shared phone only gets the
  current user's pushes.
- Tokens that Firebase reports as dead are removed automatically.

**Delivery**
- Every notification is stored and listed by `GET /notifications`.
- A push to the phone (Firebase Cloud Messaging) follows within about 30 seconds:

```json
{
  "notification": { "title": "Task sent back", "body": "Lay blocks, block B needs rework." },
  "data": { "type": "task_returned", "entity": "task", "entity_id": "…", "notification_id": "…" }
}
```

All `data` values are strings. Use `entity` and `entity_id` to open the right screen, and
`notification_id` to mark it read.

| `type` | When | Who gets it | `entity` |
|---|---|---|---|
| `task_assigned` | Someone else creates a task for a supervisor, or reassigns one to them | The task's supervisor | `task` |
| `task_submitted` | Work is handed in for review | People with `review_tasks` | `task` |
| `task_returned` | Work is sent back for rework, or a site inspection fails | The supervisor | `task` |
| `report_returned` | A daily report is sent back | The supervisor | `report` |
| `report_missing` | A required report was not filed by the cutoff | The supervisor and people with `review_reports` | `supervisor` |
| `incident_critical` | A critical incident is reported, or an incident is raised to critical | People with `manage_incidents` | `incident` |
| `manual_attendance_high` | More than 20% of a team's marks this week are manual | People with `manage_workers` | `supervisor` |
| `payroll_approved` | The supervisor's payroll is approved | The supervisor | `payroll` |
| `payroll_paid` | It is marked paid | The supervisor | `payroll` |
| `payroll_reopened` | Approved payroll is reopened | The supervisor | `payroll` |

#### #80 Overview (web)

**`GET /workforce/overview?period=2026-12`** — as the manager

```json
// 200
{
  "today": {
    "date": "2026-12-23",
    "attendance": { "assigned": 4, "present": 0, "late": 3, "absent": 1, "not_reported": 0 }
  },
  "tasks": { "assigned": 1, "in_progress": 0, "under_review": 0, "overdue": 1, "completed_this_period": 1 },
  "reports": { "required_today": 1, "filed": 0, "late": 0, "returned": 1 },
  "incidents": { "open": 0, "critical_open": 0 },
  "supervisors": [
    {
      "supervisor_id": "sup_1",
      "name": "Ibrahim Musa",
      "score": 70.6,
      "eligible_weight": 85.0,
      "executed_split": { "by_workers": 0, "by_supervisor": 0, "on_behalf": 1 },
      "rank": 1
    },
    …
  ],
  "needs_attention": [
    { "type": "task_overdue", "task_id": "tsk_4", "text": "Morning site sweep is 13 hours overdue" },
    { "type": "reports_missing", "count": 1, "text": "1 daily report not filed today" }
  ]
}
```

#### #81 List notifications

**`GET /workforce/notifications?unread=true&limit=3`** — as the supervisor

```json
// 200
{
  "data": [
    {
      "id": "ntf_1",
      "type": "payroll_paid",
      "title": "Pay sent",
      "body": "Your pay for 2026-12 was paid.",
      "entity": "payroll",
      "entity_id": "pay_1",
      "read": false,
      "created_at": "2026-12-23T21:09:32Z"
    },
    …
  ],
  "meta": { "page": 1, "limit": 3, "total": 5, "total_pages": 2 }
}
```

#### #82 Mark a notification read

**`POST /workforce/notifications/{id}/read`** — as the supervisor

```json
// 200
{ "id": "ntf_1", "read": true }
```

#### #83 Register a phone for push notifications

**`POST /workforce/devices`** — as the supervisor

```json
{ "token": "fcm_token_from_the_phone_123", "platform": "android" }
```

```json
// 201
{ "id": "dev_1" }
```

### Audit (#84)

```http
GET /audit?entity=task&entity_id=…&from=&to=&page=1&limit=25
```

Records config changes, supervisor and team changes, manual attendance, task reviews and
inspections, report reviews, incident changes and closing, KPI manual scores and every payroll step.

---

#### #84 List audit entries

**`GET /workforce/audit?entity=task&entity_id=tsk_1&limit=3`** — as the admin

```json
// 200
{
  "data": [
    {
      "id": "aud_1",
      "at": "2026-12-23T21:09:29Z",
      "by": "Grace Eze",
      "by_id": "staff_3",
      "action": "Task approved",
      "entity": "task",
      "entity_id": "tsk_1",
      "before": { "status": "under_review" },
      "after": { "status": "completed", "approved_output": 100.0 },
      "reason": "Good work"
    },
    …
  ],
  "meta": { "page": 1, "limit": 3, "total": 3, "total_pages": 1 }
}
```

---

## Known gaps vs. the original spec

- **One workspace per company**, not several (see Core concepts).
- **Workforce tasks are a second list.** They are not merged into the CRM `my-tasks`; the app
  calls `GET /workforce/my-tasks` and merges the two.
- **The existing attendance endpoints still return Lagos local time** with no zone, not UTC.
- **`POST /attendance/check-out` has no `message`** field. It returns the full attendance record.
- **`supervisor_id=me` only works for supervisors.** Office users get `404`.
- **The QR clock-in and "Add a field worker" endpoints still accept calls without a token**, for
  old app versions. Such calls skip the team rules, so always send the token.
- **Fixed thresholds.** The manual-attendance alert (20% over 7 days, at least 5 marks) and the
  50-per-day manual limit are not configurable.
- **The backend's own presets.** Industry presets live on the backend, so they can drift from the
  dashboard's own preset file.

## Error shapes

Every `/workforce/...` endpoint answers errors in the spec's shape:

```json
{ "success": false, "message": "That person is not on your team.", "code": "NOT_YOUR_TEAM", "errors": {} }
```

`message` is written to be shown as-is. `errors` holds per-field messages on a `422`.

The **existing** endpoints (`/staffs/...`, `/clock-in/...`, `/attendance/...`, `/update/...`)
mix two shapes:

- **Their old errors keep the old shape**, `{ "detail": "..." }`. Examples: "Staff not found",
  and the duplicate phone number on #24.
- **The new workforce rules inside them use the shape above.** Examples: `NOT_YOUR_TEAM`,
  `FIELD_WORKERS_ONLY`, and `VALIDATION_FAILED` for the field-worker checks.

Read `message` if present, else `detail`.

All codes from Section 16.2 of the spec are used, with its messages. These are also returned:

| Code | Status | When |
|---|---|---|
| `NOT_SIGNED_IN` | 401 | No token, or an invalid token |
| `FORBIDDEN` | 403 | Missing permission |
| `NOT_A_SUPERVISOR` | 403 | A supervisor-only action (filing a report) by someone else |
| `SUPERVISOR_SUSPENDED` | 403 / 409 | 403: the caller is a suspended supervisor, or someone tried to check a suspended supervisor in or out. 409: work assigned to a suspended supervisor |
| `MANAGE_TEAM_OFF` | 403 | The supervisor may not add people (`config.permissions.manage_team`) |
| `FIELD_WORKERS_ONLY` | 403 | A supervisor tried to create someone with an email (a login) |
| `NOT_FOUND` | 404 | Not found, or outside the caller's company or team |
| `WORKSPACE_NOT_SET_UP` | 404 | The company has no workspace yet |
| `WORKSPACE_EXISTS` | 409 | A second workspace |
| `ATTENDANCE_ALREADY_RECORDED` | 409 | A manual entry for a day that already has a real clock-in |
| `TASK_NOT_WORKABLE` | 409 | Progress or a checklist tick on a task that is not being worked on |
| `TASK_NOT_UNDER_REVIEW` | 409 | Approving or returning a task that is not waiting for review |
| `TASK_CLOSED` | 409 | Editing a completed or cancelled task |
| `TASK_NOT_DELETABLE` | 409 | Deleting a task past `assigned` (started, has progress, or handed in). Cancel it instead |
| `INVALID_STATUS_CHANGE` | 409 | Start, hold, resume or cancel not allowed from the current status |
| `INSPECTION_NOT_NEEDED` / `INSPECTION_ALREADY_RECORDED` | 409 | An inspection the task does not need, or a second one |
| `INCIDENT_CLOSED` | 409 | Changing a closed incident (admins excepted) |
| `PAYROLL_NOT_APPROVED` | 409 | Marking pending payroll as paid |
| `PAYROLL_PAID` | 409 | Reopening paid payroll |
| `REQUEST_IN_PROGRESS` | 409 | The first request with this `Idempotency-Key` is still running; retry shortly |
| `IDEMPOTENCY_KEY_REUSED` | 422 | The same `Idempotency-Key` was sent with a different body; use a new key per action |
| `VALIDATION_FAILED` | 422 | Field errors; see `errors` |
| `FILE_TOO_LARGE` / `UNSUPPORTED_FILE` | 413 / 415 | Uploads |
| `RATE_LIMITED` | 429 | Too many manual attendance entries |
| `UPLOAD_FAILED` / `UPLOADS_UNAVAILABLE` | 502 / 503 | Photo storage failed or is not available; try again later |
