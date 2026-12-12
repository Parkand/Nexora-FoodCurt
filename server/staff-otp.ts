import { staffIdentityMatches, staffOtpKey } from "../domain/access";
import { otpValid, type OtpScope, type StoredOtp } from "../domain/otp";
import { insist } from "../domain/rules";
import type { Actor, Role } from "../domain/types";
import type { Conn } from "./db";
import { insertSession } from "./session-store";

export type StaffOtpScope = Extract<OtpScope, { kind: "staff" }>;
type Queryable = Pick<Conn, "query">;
type StaffAccount = { id: string; data: Actor };

/**
 * Locks the account row and confirms it is still the unique owner of the
 * phone + role pair. Locking the account before touching OTP rows gives
 * verification, issuance and phone changes the same lock order.
 */
export async function staffOwner(
  client: Queryable,
  scope: StaffOtpScope,
  phone: string,
  accountId: string,
): Promise<StaffAccount | null> {
  const locked = (
    await client.query("SELECT id,data FROM accounts WHERE id=$1 FOR UPDATE", [
      accountId,
    ])
  ).rows[0] as StaffAccount | undefined;
  if (
    !locked ||
    locked.id !== accountId ||
    !staffIdentityMatches(locked.data, scope.role, phone)
  )
    return null;

  const owners = await client.query(
    "SELECT id FROM accounts WHERE data->>'role'=$1 AND data->>'phone'=$2",
    [scope.role, phone],
  );
  if (owners.rowCount !== 1 || owners.rows[0].id !== accountId) return null;
  return { id: locked.id, data: locked.data };
}

/**
 * Consumes a staff code and returns only the account for which it was issued.
 * A code issued for account A can never resolve to account B after the phone
 * is transferred: ownership is re-checked on A under a row lock.
 */
export async function consumeStaffOtp(
  client: Queryable,
  scope: StaffOtpScope,
  phone: string,
  key: string,
  code: string,
) {
  const stored = (
    await client.query("SELECT data FROM objects WHERE kind='otp' AND id=$1", [
      key,
    ])
  ).rows[0]?.data as StoredOtp | undefined;
  const storedAccountId =
    stored?.scope === "staff" && stored.role === scope.role
      ? stored.accountId
      : undefined;
  insist(storedAccountId, "کد معتبر نیست");

  const account = await staffOwner(client, scope, phone, storedAccountId);
  insist(account, "کد معتبر نیست");

  // The account lock is held before this delete, so a concurrent phone change
  // either completed first (code is gone) or waits and invalidates it after.
  const deleted = (
    await client.query(
      "DELETE FROM objects WHERE kind='otp' AND id=$1 RETURNING data",
      [key],
    )
  ).rows[0]?.data as StoredOtp | undefined;
  insist(
    otpValid(deleted, scope, key, code, Date.now(), storedAccountId),
    "کد معتبر نیست",
  );
  return account;
}

/** Verifies a staff code and inserts the session in the same transaction. */
export async function staffOtpLogin(
  client: Queryable,
  scope: StaffOtpScope,
  phone: string,
  key: string,
  code: string,
) {
  const account = await consumeStaffOtp(client, scope, phone, key, code);
  const token = await insertSession(client, account.id);
  return { account, token };
}

/**
 * Invalidates pending staff codes for the old and new phone, plus any code
 * bound to this account id. Called inside the same transaction that changes
 * the phone.
 */
export async function clearStaffOtps(
  client: Queryable,
  accountId: string,
  role: Role,
  ...phones: string[]
) {
  const keys = new Set(
    phones
      .filter((phone) => Boolean(phone))
      .map((phone) => staffOtpKey(role, phone)),
  );
  for (const key of keys)
    await client.query("DELETE FROM objects WHERE kind='otp' AND id=$1", [
      key,
    ]);
  await client.query(
    "DELETE FROM objects WHERE kind='otp' AND data->>'accountId'=$1",
    [accountId],
  );
}
