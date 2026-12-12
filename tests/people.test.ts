import assert from "node:assert/strict";
import { test } from "node:test";
import { isPeopleRole, peopleRoles } from "../domain/people";
import { navigation } from "../domain/navigation";
import { staffIdentityMatches, phoneRoleTaken } from "../domain/access";
import { profileState } from "../domain/profile";
import type { Actor } from "../domain/types";

const person: Actor = { id: "staff:example", name: "آزمایشی", role: "hygiene", phone: "09000000001", managedStaff: true };

test("people manager nav and role allowlist do not grant privilege escalation", () => {
  for (const role of ["operations", "courier", "service", "hygiene", "finance", "tower"]) assert.ok(isPeopleRole(role));
  assert.equal(new Set(peopleRoles.map(({ role }) => role)).size, peopleRoles.length);
  for (const role of ["manager", "customer", "stall", "operator", null]) assert.equal(isPeopleRole(role), false);
  assert.ok(navigation({ ...person, role: "manager" }).some(item => item.href === "/people"));
  assert.ok(!navigation(person).some(item => ["/operations", "/settings", "/people"].includes(item.href)));
});

test("registered person must complete profile and inactive accounts cannot own OTP", () => {
  assert.equal(profileState(person).complete, false);
  assert.equal(profileState({ ...person, firstName: "نام", lastName: "نام خانوادگی" }).complete, true);
  assert.equal(staffIdentityMatches(person, "hygiene", person.phone!), true);
  assert.equal(staffIdentityMatches({ ...person, disabledAt: "2026-12-12" }, "hygiene", person.phone!), false);
  assert.equal(staffIdentityMatches(person, "tower", person.phone!), false);
  assert.equal(phoneRoleTaken([person], "hygiene", person.phone!, "other"), true);
});
