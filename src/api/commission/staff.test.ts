import assert from "node:assert/strict";
import test from "node:test";
import { isSalesRep, staffListFrom, toTeamMember } from "./staff";

test("Sales Rep, sales rep, Sales_Rep and Sales all count; other roles do not", () => {
  for (const r of ["Sales Rep", "sales rep", "Sales_Rep", "sales-rep", "Sales", "SALES REPRESENTATIVE"]) assert.equal(isSalesRep(r), true, r);
  for (const r of ["HR", "Finance", "Supervisor", "Sales Manager", "Wholesale", "", undefined, null]) assert.equal(isSalesRep(r), false, String(r));
});

test("a staff record is read whichever shape the team API uses", () => {
  assert.deepEqual(toTeamMember({ id: "1", full_name: "A B", role: "Sales Rep", phone: "080" }), { id: "1", name: "A B", email: "", phone: "080", role: "Sales Rep" });
  assert.equal(toTeamMember({ staff_id: 7, first_name: "A", last_name: "B", role: { name: "HR" } })?.role, "HR");
  assert.equal(toTeamMember({ id: "2", name: "C", roles: [{ name: "Sales_Rep" }] })?.role, "Sales_Rep");
  assert.equal(toTeamMember({ name: "no id" }), null);
});

test("the staff list is found in the common response shapes", () => {
  assert.equal(staffListFrom([1]).length, 1);
  assert.equal(staffListFrom({ data: [1, 2] }).length, 2);
  assert.equal(staffListFrom({ staffs: [1] }).length, 1);
  assert.equal(staffListFrom(undefined).length, 0);
});
