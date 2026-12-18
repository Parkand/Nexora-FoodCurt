import assert from "node:assert/strict";
import { staffOtpKey } from "../domain/access";
import {
  otpRecord,
  otpStorageKey,
  type StoredOtp,
} from "../domain/otp";
import type { Actor } from "../domain/types";
import type { Conn } from "../server/db";
import { verifyPassword } from "../server/password";
import { clearStaffOtps, staffOtpLogin } from "../server/staff-otp";
import {
  saveStaffLoginPhone,
  setStaffLoginPhone,
} from "../server/staff-phone";

type Row = {
  id?: string;
  data?: unknown;
  digest?: string;
  until?: string | number;
  scope?: string | null;
  role?: string | null;
  accountId?: string | null;
};
type Reply = { rows: Row[]; rowCount?: number | null };
type Handler = (sql: string, parameters?: unknown[]) => Reply;

function fakeClient(handler: Handler) {
  const calls: { sql: string; parameters?: unknown[] }[] = [];
  const client = {
    query: async (sql: string, parameters?: unknown[]) => {
      calls.push({ sql, parameters });
      return handler(sql, parameters);
    },
  } as unknown as Pick<Conn, "query">;
  return { client, calls };
}

const scope = { kind: "staff", role: "manager" } as const;
const phone = "09120000001";
const key = otpStorageKey(scope, phone);
const accountA: { id: string; data: Actor } = {
  id: "account:a",
  data: {
    id: "account:a",
    name: "Manager A",
    role: "manager",
    phone,
  },
};
const stored = otpRecord(scope, key, "123456", Date.now(), accountA.id);

function otpRow(record: StoredOtp | undefined | null): Row | undefined {
  if (!record) return undefined;
  return {
    digest: record.digest,
    until: String(record.until),
    scope: record.scope ?? null,
    role: record.role ?? null,
    accountId: record.accountId ?? null,
  };
}

function replyFor({
  storedRow = stored,
  account = accountA,
  owners = [{ id: accountA.id }],
  deleteRow = storedRow,
}: {
  storedRow?: StoredOtp | undefined;
  account?: { id: string; data: Actor } | undefined;
  owners?: { id: string }[];
  deleteRow?: StoredOtp | null;
}): Handler {
  return (sql) => {
    if (
      sql.startsWith("SELECT") &&
      sql.includes("FROM otp_codes WHERE key=$1")
    ) {
      const row = otpRow(storedRow);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes("SELECT id,data FROM accounts WHERE id=$1 FOR UPDATE"))
      return { rows: account ? [account] : [], rowCount: account ? 1 : 0 };
    if (sql.includes("SELECT id FROM accounts WHERE data->>'role'"))
      return { rows: owners, rowCount: owners.length };
    if (sql.startsWith("DELETE FROM otp_codes WHERE key=$1")) {
      const row = otpRow(deleteRow);
      return { rows: row ? [row] : [], rowCount: row ? 1 : 0 };
    }
    if (sql.includes("INSERT INTO sessions"))
      return { rows: [], rowCount: 1 };
    throw Error("unexpected SQL in test: " + sql);
  };
}

function sessionInserted(calls: { sql: string; parameters?: unknown[] }[]) {
  const inserts = calls.filter((call) => call.sql.includes("INSERT INTO sessions"));
  return inserts.length === 1 ? inserts[0] : null;
}

async function main() {
// 1. Normal staff OTP login: the code resolves to its bound account and the
//    session row is inserted for exactly that account.
{
  const { client, calls } = fakeClient(replyFor({}));
  const result = await staffOtpLogin(client, scope, phone, key, "123456");
  assert.equal(result.account.id, accountA.id);
  assert.match(result.token, /^[0-9a-f]{64}$/);
  const insert = sessionInserted(calls);
  assert.ok(insert, "exactly one session insert");
  assert.equal(insert!.parameters?.[1], accountA.id);
  console.log("PASS  normal staff OTP creates a session for its bound account");
}

// 2. Regression: a code issued for A is rejected after the number belongs to B.
//    No session insert may happen.
{
  const moved = {
    ...accountA,
    data: { ...accountA.data, phone: "09120000002" },
  };
  const { client, calls } = fakeClient(
    replyFor({ account: moved, owners: [{ id: "account:b" }] }),
  );
  await assert.rejects(
    () => staffOtpLogin(client, scope, phone, key, "123456"),
    /کد معتبر نیست/,
  );
  assert.equal(sessionInserted(calls), null, "old code must not create a session");
  assert.ok(
    !calls.some((call) => call.sql.includes("DELETE FROM otp_codes WHERE key=$1")),
    "ownership check fails before the second account can be considered",
  );
  console.log("PASS  old code is rejected after the phone moves to another account");
}

// 3. Concurrent phone change wins after the account lock: the OTP row is gone.
//    Verification rejects and no session is written.
{
  const { client, calls } = fakeClient(
    replyFor({ account: accountA, owners: [{ id: accountA.id }], deleteRow: null }),
  );
  await assert.rejects(
    () => staffOtpLogin(client, scope, phone, key, "123456"),
    /کد معتبر نیست/,
  );
  assert.equal(sessionInserted(calls), null);
  console.log("PASS  a phone change that invalidates the code blocks the session");
}

// 4. Ownership changes that must always fail.
{
  const roleChanged = {
    ...accountA,
    data: { ...accountA.data, role: "operations" as const },
  };
  {
    const { client, calls } = fakeClient(replyFor({ account: roleChanged }));
    await assert.rejects(
      () => staffOtpLogin(client, scope, phone, key, "123456"),
      /کد معتبر نیست/,
    );
    assert.equal(sessionInserted(calls), null);
  }
  {
    const { client, calls } = fakeClient(
      replyFor({ owners: [{ id: accountA.id }, { id: "account:b" }] }),
    );
    await assert.rejects(
      () => staffOtpLogin(client, scope, phone, key, "123456"),
      /کد معتبر نیست/,
    );
    assert.equal(sessionInserted(calls), null);
  }
  {
    const { client, calls } = fakeClient(
      replyFor({
        deleteRow: otpRecord(scope, key, "654321", Date.now(), accountA.id),
      }),
    );
    await assert.rejects(
      () => staffOtpLogin(client, scope, phone, key, "123456"),
      /کد معتبر نیست/,
    );
    assert.equal(sessionInserted(calls), null);
  }
  {
    const expired = otpRecord(scope, key, "123456", Date.now() - 200000, accountA.id);
    const { client, calls } = fakeClient(
      replyFor({ storedRow: expired, deleteRow: expired }),
    );
    await assert.rejects(
      () => staffOtpLogin(client, scope, phone, key, "123456"),
      /کد معتبر نیست/,
    );
    assert.equal(sessionInserted(calls), null);
  }
  {
    const legacy = { ...stored, accountId: undefined };
    const { client, calls } = fakeClient(replyFor({ storedRow: legacy, deleteRow: legacy }));
    await assert.rejects(
      () => staffOtpLogin(client, scope, phone, key, "123456"),
      /کد معتبر نیست/,
    );
    assert.equal(sessionInserted(calls), null);
  }
  console.log("PASS  role change, ambiguity, wrong/expired code and legacy records fail closed");
}

// 5. Phone changes invalidate pending codes for old and new numbers plus any
//    code already bound to the account.
{
  const { client, calls } = fakeClient(() => ({ rows: [], rowCount: 0 }));
  await clearStaffOtps(client, accountA.id, "manager", phone, "09120000002");
  const deletes = calls.filter((call) => call.sql.includes("DELETE FROM otp_codes"));
  const params = deletes.map((call) => call.parameters?.[0]);
  assert.equal(deletes.length, 3);
  assert.ok(params.includes(staffOtpKey("manager", phone)));
  assert.ok(params.includes(staffOtpKey("manager", "09120000002")));
  assert.ok(params.includes(accountA.id));
  console.log("PASS  old, new and account-bound pending codes are invalidated");
}

// 6. The real transaction body only updates phone and clears codes; duplicate
//    role+phone and customer targets are rejected.
{
  const target = {
    ...accountA,
    data: { ...accountA.data, phone: "09120000001" },
  };
  const { client, calls } = fakeClient((sql) => {
    if (sql.includes("SELECT id,data FROM accounts WHERE id=$1 FOR UPDATE"))
      return { rows: [target], rowCount: 1 };
    if (sql.includes("pg_advisory_xact_lock")) return { rows: [], rowCount: null };
    if (sql.includes("SELECT id,data FROM accounts WHERE data->>'phone'"))
      return { rows: [], rowCount: 0 };
    if (sql.includes("UPDATE accounts")) return { rows: [], rowCount: 1 };
    if (sql.includes("DELETE FROM otp_codes")) return { rows: [], rowCount: 0 };
    throw Error("unexpected SQL in test: " + sql);
  });
  await setStaffLoginPhone(client, accountA.id, "09120000002");
  const update = calls.find((call) => call.sql.includes("UPDATE accounts"));
  assert.ok(update);
  assert.ok(update!.sql.includes("jsonb_build_object('phone'"));
  assert.ok(!update!.sql.includes("password_hash"));
  assert.deepEqual(update!.parameters, ["09120000002", accountA.id]);
  assert.equal(
    calls.filter((call) => call.sql.includes("DELETE FROM otp_codes")).length,
    3,
  );

  const duplicate = {
    id: "account:b",
    data: { id: "account:b", name: "Manager B", role: "manager" as const, phone: "09120000002" },
  };
  const duplicateCalls: string[] = [];
  const { client: duplicateClient } = fakeClient((sql) => {
    duplicateCalls.push(sql);
    if (sql.includes("SELECT id,data FROM accounts WHERE id=$1 FOR UPDATE"))
      return { rows: [target], rowCount: 1 };
    if (sql.includes("pg_advisory_xact_lock")) return { rows: [], rowCount: null };
    if (sql.includes("SELECT id,data FROM accounts WHERE data->>'phone'"))
      return { rows: [duplicate], rowCount: 1 };
    throw Error("unexpected SQL in test: " + sql);
  });
  await assert.rejects(
    () => setStaffLoginPhone(duplicateClient, accountA.id, "09120000002"),
    /قبلاً ثبت شده/,
  );
  assert.ok(!duplicateCalls.includes("UPDATE accounts"));
  console.log("PASS  phone update is limited to the phone field and duplicate role+phone is rejected");
}

// 7. Normal password login path remains available; the demo manager still uses
//    the empty-password path, and non-manager account mutations are refused.
{
  assert.equal(verifyPassword(null, "", "manager", true), true);
  assert.equal(verifyPassword(null, "", "operations", true), true);
  assert.equal(verifyPassword(null, "", "customer", true), false);
  await assert.rejects(
    () =>
      saveStaffLoginPhone(
        { id: "ops", name: "Ops", role: "operations" },
        accountA.id,
        phone,
      ),
    /فقط در اختیار مدیر/,
  );
  await assert.rejects(
    () =>
      saveStaffLoginPhone(
        { id: "manager", name: "Manager", role: "manager" },
        accountA.id,
        "not-a-phone",
      ),
    /شماره موبایل/,
  );
  console.log("PASS  password login and manager-only phone changes still work");
}
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
