# Rider & Driver Commission: how it joins the existing modules

Commission is a layer over what already exists. It keeps no copy of tasks, people, trips or bank runs.

| Number | Read from | Endpoint / screen today | Add |
|---|---|---|---|
| Riders | Team management | staff list, filtered to the Sales Rep role (also `Sales`, `Sales_Rep`) | a rider profile on the staff record: `commission_plan_id`, `vehicle_category`, `vehicle_reg`, `supervisor_id`, bank name, account number and account name. Having a plan means the person is enrolled. |
| Tasks given | Create tasks | `POST /tasks/`, `GET /tasks/company/{id}` | `kind`, `expected_minutes`, `proof_required` |
| Done and proven | Manage tasks | task status pending/completed/overdue | `verification` (pending/verified/rejected/excluded) with who and when |
| On time | Manage tasks | task date, time, completion time | `expected_minutes` |
| On route | Travel monitoring | trips, route points, stops | planned route per task (pickup → drop-off), and a compliance result per trip |
| Days worked | Attendance (clock-in and check-in) | days with a check-in | none |
| Approve and pay | Riders & Commission (its own) | to check → to approve → ready to pay → paid, by hand | weekly payslip with the amount to release, a downloadable pay list (Excel and PDF) and a payment reference. Not linked to Daily attendance and payout, which is for day workers. A bank link can come later. |
| Who may approve | Roles and permissions | `commission_management` | none |

## New in commission
1. Named pay plans (base per day, an amount per measure, weekly bonus and its conditions, required proof). There is no 100% rule: commission is the sum of the amounts. Each enrolled rider is assigned one plan. Route rules and approval rules stay company-wide.
2. The calculation (see `src/api/commission/calc.ts`). The server must return the same figures; the web calculation is the reference.
3. Route issues: a case per off-route event, with a supervisor decision and notes. Only a confirmed serious case can affect pay.
4. A weekly statement per person: base, bonus, commission by measure, adjustments, status history.
5. An audit trail of every rule change, decision, adjustment and status change.

## Rules the backend must enforce
- A task counts only when `verification = verified`.
- A GPS alert never changes pay. Only a case confirmed by a supervisor does.
- The person who prepared or adjusted a statement cannot approve it. Above the second-approval amount, a different second approver is required.
- Paid statements are locked. Corrections are reversals with a reason.
- Never create the same statement twice for one person and period.
- Pay rules apply from the next period, never to closed periods.

## Types
See `TaskCommissionFields` and `RiderProfileFields` in `src/api/commission/types.ts`.
