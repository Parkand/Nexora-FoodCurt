import { phoneRoleTaken } from "../domain/access";
import { insist, mobile } from "../domain/rules";
import type { Actor } from "../domain/types";
import { tx } from "./db";
import type { Conn } from "./db";
import { clearStaffOtps } from "./staff-otp";

/**
 * Transaction body for registering or clearing a staff login phone. The
 * account row is locked first, so OTP verification (which locks the account
 * before deleting the code) cannot interleave into a session for the previous
 * or next owner.
 */
export async function setStaffLoginPhone(
  client: Pick<Conn, "query">,
  id: string,
  phone: string,
) {
  const targetRow = (
    await client.query("SELECT id,data FROM accounts WHERE id=$1 FOR UPDATE", [
      id,
    ])
  ).rows[0] as { id: string; data: Actor } | undefined;
  insist(targetRow?.id === id, "حساب همکار پیدا نشد");
  const target = targetRow.data;
  insist(target.role !== "customer", "حساب همکار پیدا نشد");
  const oldPhone = String(target.phone ?? "");

  if (phone) {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "staff-phone:" + target.role + ":" + phone,
    ]);
    const rows = (
      await client.query(
        "SELECT id,data FROM accounts WHERE data->>'phone'=$1 AND id<>$2",
        [phone, id],
      )
    ).rows as { id: string; data: Actor }[];
    insist(
      !phoneRoleTaken(
        rows.map((row) => ({ ...row.data, id: row.id })),
        target.role,
        phone,
        id,
      ),
      "این شماره برای همین نقش قبلاً ثبت شده است",
    );
  }

  const updated = await client.query(
    "UPDATE accounts SET data=data || jsonb_build_object('phone',$1::text) WHERE id=$2 AND data->>'role'<>'customer'",
    [phone, id],
  );
  insist(updated.rowCount === 1, "حساب همکار پیدا نشد");

  // Invalidate pending codes for the old and new number, and anything already
  // bound to this account, in the same transaction as the phone change.
  await clearStaffOtps(client, id, target.role, oldPhone, phone);
  if (target.managedStaff && oldPhone !== phone)
    await client.query("DELETE FROM sessions WHERE actor=$1", [id]);
}

export async function saveStaffLoginPhone(
  manager: Actor,
  id: string,
  rawPhone: string,
) {
  insist(
    manager.role === "manager",
    "تغییر شمارهٔ ورود همکاران فقط در اختیار مدیر است",
  );
  const phone = String(rawPhone ?? "").trim() ? mobile(String(rawPhone)) : "";

  await tx((client) => setStaffLoginPhone(client, id, phone));
  return phone;
}
