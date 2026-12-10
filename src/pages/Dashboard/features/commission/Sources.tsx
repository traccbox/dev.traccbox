import React from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckCircle2, CircleDashed } from "lucide-react";
import { Panel, Pill } from "./ui";

/**
 * Commission does not keep its own tasks, people, trips or bank runs. It reads
 * them from the modules that already exist, and adds only what is new. This
 * page says which module each number comes from, and what still has to be added.
 */
type Row = {
  figure: string;
  from: string;
  to: string;
  have: string;
  add?: string;
};

const ROWS: Row[] = [
  { figure: "Riders", from: "Team management", to: "/dashboard/settings/team", have: "Name, phone and role. A rider is a staff member with the Sales Rep role.", add: "Pay plan, vehicle and bank account, set when the admin enrols them." },
  { figure: "Tasks given to a rider", from: "Create tasks", to: "/dashboard/field-reps/create-tasks", have: "Title, customer, pickup and drop-off with map position, date, time and priority.", add: "Four small fields: proof required, expected minutes, original or extra, and a verified step." },
  { figure: "Tasks done and proven", from: "Manage tasks", to: "/dashboard/field-reps/manage-task", have: "Pending, completed and overdue.", add: "A \"verified\" or \"not verified\" result once the proof (OTP, photo, signature or QR) is checked." },
  { figure: "Finished on time", from: "Manage tasks", to: "/dashboard/field-reps/manage-task", have: "The task date and time, and when it was completed.", add: "The expected time for the task, to compare against." },
  { figure: "Stayed on the route", from: "Travel monitoring", to: "/dashboard/travel-monitoring", have: "The GPS trail, stops and live position of every trip.", add: "The planned route (pickup to drop-off) to compare the trail with." },
  { figure: "Days worked", from: "Attendance", to: "/dashboard/travel-monitoring", have: "Clock-in and check-in records.", add: "Nothing. Used as it is." },
  { figure: "Paying riders", from: "Riders & Commission", to: "/dashboard/commission/payments", have: "Nothing to reuse. Daily attendance and payout is for day workers.", add: "A weekly payslip and pay list. Payment is made by hand for now, and a bank link can come later." },
  { figure: "Who may approve", from: "Roles and permissions", to: "/dashboard/settings/roles", have: "View commission and Approve commission permissions.", add: "Nothing. Used as it is." },
  { figure: "Route zones", from: "Work areas", to: "/dashboard/work-areas", have: "Map areas, rules and violations for sites.", add: "Nothing yet. Delivery routes use the planned route instead of a fixed zone." },
];

export const NEW_HERE = [
  "Pay rules: daily rate, weekly commission, bonus, the four shares and the route rules.",
  "The calculation that turns tasks, proof, route and time into commission.",
  "Route issues: the supervisor's decision on each off-route case.",
  "The weekly payslip that adds it all up.",
];

export default function Sources() {
  return (
    <div className="space-y-5">
      <Panel title="Where the numbers come from" subtitle="Commission reads from your existing modules. Nothing is typed in twice.">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-gray-100 text-xs text-gray-500">
              <tr>
                <th className="py-2 pr-3 font-medium">Number</th>
                <th className="px-3 py-2 font-medium">Comes from</th>
                <th className="px-3 py-2 font-medium">Already there</th>
                <th className="px-3 py-2 font-medium">Still to add</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {ROWS.map((r) => (
                <tr key={r.figure} className="align-top">
                  <td className="py-3 pr-3 font-medium text-gray-900">{r.figure}</td>
                  <td className="px-3 py-3">
                    <Link to={r.to} className="inline-flex items-center gap-1 font-medium text-[#1658E5] hover:underline">{r.from}<ArrowUpRight className="h-3.5 w-3.5" /></Link>
                  </td>
                  <td className="px-3 py-3 text-xs text-gray-600"><span className="flex gap-1.5"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />{r.have}</span></td>
                  <td className="px-3 py-3 text-xs text-gray-600">
                    {r.add?.startsWith("Nothing") ? <Pill tone="green">Nothing to add</Pill> : <span className="flex gap-1.5"><CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />{r.add}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
      <Panel title="What commission adds on top" subtitle="Only these are new.">
        <ul className="grid gap-2 md:grid-cols-2">
          {NEW_HERE.map((t) => <li key={t} className="flex gap-2 rounded-xl bg-gray-50 px-3 py-2 text-sm text-gray-700"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#1658E5]" />{t}</li>)}
        </ul>
        <p className="mt-3 text-xs text-gray-500">The people, tasks and routes on the other screens are sample data until these links are connected.</p>
      </Panel>
    </div>
  );
}
