import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";
import {
  apiActionAllowed,
  isStaffLoginRole,
  orderScope,
  phoneRoleTaken,
  staffIdentityMatches,
  staffLoginRoles,
  staffOtpKey,
} from "../domain/access";
import { otpRecord, otpStorageKey, otpValid, parseOtpScope } from "../domain/otp";
import { profileGate, profileState } from "../domain/profile";
import { navigation } from "../domain/navigation";
import { roleNames, testLanding } from "../domain/test-accounts";
import { verifyPassword } from "../server/password";

const phone = "09121234567";
const passwordHash = (password: string) => {
  const salt = "0123456789abcdef0123456789abcdef";
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
};

// 1. Password login stays available for every staff role, including manager.
const hash = passwordHash("correct horse");
for (const role of staffLoginRoles) {
  assert.equal(
    verifyPassword(hash, "correct horse", role, false),
    true,
    `password login must work for ${role}`,
  );
  assert.equal(
    verifyPassword(hash, "wrong password", role, false),
    false,
    `wrong password must fail for ${role}`,
  );
}
assert.equal(verifyPassword(null, "", "manager", true), true, "demo empty password for staff");
assert.equal(verifyPassword(null, "", "customer", true), false, "demo customer still needs a password");
assert.equal(isStaffLoginRole("customer"), false, "customer is not a staff login role");
assert.equal(isStaffLoginRole("hygiene"), true);
console.log("PASS  password login kept for all staff roles; customer untouched");

// 2. Mobile OTP is the second staff method and is bound to phone + role.
const managerScope = parseOtpScope("staff", "manager");
const operationsScope = parseOtpScope("staff", "operations");
const customerScope = parseOtpScope(undefined, undefined);
assert.deepEqual(managerScope, { kind: "staff", role: "manager" });
assert.deepEqual(customerScope, { kind: "customer" });
assert.throws(() => parseOtpScope("staff", "customer"), /نقش همکار/);

const managerKey = otpStorageKey(managerScope, phone);
const operationsKey = otpStorageKey(operationsScope, phone);
const customerKey = otpStorageKey(customerScope, phone);
assert.equal(managerKey, staffOtpKey("manager", phone), "one key format");
assert.notEqual(managerKey, operationsKey, "role changes the OTP key");
assert.notEqual(managerKey, customerKey, "staff and customer OTP keys are separate");
assert.notEqual(operationsKey, customerKey);

const managerAccount = "account:manager";
const managerCode = otpRecord(managerScope, managerKey, "123456", 1_000, managerAccount);
assert.equal(
  otpValid(managerCode, managerScope, managerKey, "123456", 2_000, managerAccount),
  true,
  "code is valid for the same phone, role and account",
);
assert.equal(
  otpValid(managerCode, managerScope, managerKey, "123456", 2_000, "account:other"),
  false,
  "manager code cannot be used for another account",
);
assert.equal(
  otpValid(
    { ...managerCode, accountId: undefined },
    managerScope,
    managerKey,
    "123456",
    2_000,
    managerAccount,
  ),
  false,
  "a staff code without an account binding is rejected",
);
assert.equal(
  otpValid(managerCode, operationsScope, operationsKey, "123456", 2_000, "account:operations"),
  false,
  "manager code cannot be used for operations",
);
assert.equal(
  otpValid(managerCode, customerScope, customerKey, "123456", 2_000),
  false,
  "staff code cannot be used in the customer flow",
);
assert.equal(
  otpValid(managerCode, managerScope, managerKey, "654321", 2_000, managerAccount),
  false,
  "wrong code is rejected",
);
assert.equal(
  otpValid(managerCode, managerScope, managerKey, "123456", 200_000, managerAccount),
  false,
  "expired code is rejected",
);
assert.equal(
  staffIdentityMatches({ role: "customer", phone }, "manager", phone),
  false,
  "a customer account is not a staff identity",
);
assert.equal(
  staffIdentityMatches({ role: "operations", phone }, "manager", phone),
  false,
  "the same phone under another role is a different identity",
);
assert.equal(
  staffIdentityMatches({ role: "manager", phone }, "manager", phone),
  true,
);
console.log("PASS  staff OTP separated from customer OTP and bound to phone + role");

// 3. Profile completion is server-derived; an existing session locks next request.
const incomplete = {
  id: "ops-1",
  name: "اپراتور",
  role: "operations" as const,
  firstName: "",
  lastName: "",
  phone: "",
};
const incompleteState = profileState(incomplete);
assert.equal(incompleteState.complete, false);
assert.deepEqual(incompleteState.missing, ["firstName", "lastName", "phone"]);
assert.equal(profileGate(incomplete), "/profile?required=1");

// The same session object becomes unlocked only when current account data is complete.
const completed = {
  ...incomplete,
  firstName: "نیما",
  lastName: "رضایی",
  phone,
};
assert.equal(profileGate(completed), null);
assert.equal(profileState(completed).complete, true, "existing session unlocks from fresh data");

const stallIncomplete = {
  id: "stall-1",
  name: "",
  role: "stall" as const,
  firstName: "مریم",
  lastName: "احمدی",
  phone,
};
assert.deepEqual(profileState(stallIncomplete).missing, ["name"]);
assert.equal(
  profileState({ ...stallIncomplete, name: "گریل‌خانه" }).complete,
  true,
  "stall needs a stall name",
);
assert.equal(
  profileState({
    name: "مشتری",
    role: "customer",
    firstName: "",
    lastName: "",
    phone,
  }).complete,
  true,
  "customer profile is never locked",
);
console.log("PASS  profile lock covers incomplete, completed and current-session cases");

for (const role of ["hygiene", "tower"] as const) {
  assert.equal(apiActionAllowed(role, "notices"), true);
  assert.equal(apiActionAllowed(role, "orders"), false);
  assert.equal(apiActionAllowed(role, "manage"), false);
  assert.equal(apiActionAllowed(role, "office"), false);
  assert.equal(orderScope(role), null, `${role} must not see the orders list`);
  const hrefs = navigation({ id: role, name: role, role }).map((item) => item.href);
  const allowedPages = role === "hygiene" ? ["/workspace", "/reports", "/hygiene"] : ["/workspace", "/reports"];
  assert.deepEqual(hrefs, allowedPages, `${role} must stay within its reporting scope`);
  assert.ok(!hrefs.includes("/office"));
  assert.equal(roleNames[role].length > 0, true);
  assert.equal(testLanding[role], "/workspace");
}

// Existing order access is preserved.
assert.equal(orderScope("manager"), "all");
assert.equal(orderScope("operations"), "all");
assert.equal(orderScope("finance"), "all");
assert.equal(orderScope("stall"), "stall");
assert.equal(orderScope("courier"), "courier");
assert.equal(orderScope("customer"), "customer");
console.log("PASS  hygiene/tower denied orders and operational pages; existing access preserved");

// 5. Normalized phone + role uniqueness, including the concurrent-save rule.
const rows = [
  { id: "a", role: "manager", phone },
  { id: "b", role: "operations", phone },
  { id: "c", role: "manager", phone: "09120000000" },
];
assert.equal(phoneRoleTaken(rows, "manager", phone, "b"), true);
assert.equal(phoneRoleTaken(rows, "operations", phone, "a"), true);
assert.equal(phoneRoleTaken(rows, "finance", phone, "a"), false, "same phone may serve another role");
assert.equal(phoneRoleTaken(rows, "manager", phone, "a"), false, "the same account may keep its phone");
assert.equal(phoneRoleTaken(rows, "manager", "09120000000", "a"), true);
console.log("PASS  phone + role uniqueness rule covers same account, other role and duplicate");

console.log("staff access targeted tests: 5 scenarios passed");
