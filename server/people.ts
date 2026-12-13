import { randomUUID } from "node:crypto";
import { db, tx } from "./db";
import { setStaffLoginPhone } from "./staff-phone";
import { clearStaffOtps } from "./staff-otp";
import { isPeopleRole, type PersonRow } from "../domain/people";
import { profileState } from "../domain/profile";
import { insist, mobile } from "../domain/rules";
import type { Actor } from "../domain/types";

export async function listPeople(manager: Actor): Promise<PersonRow[]> {
  insist(manager.role === "manager", "فقط مدیر مجاز است");
  // Keep unconfigured test identities out of real staff management without deleting them.
  const result = await db.query(`SELECT id,data FROM accounts
    WHERE NOT (
      id IN ('demo:hygiene:1', 'demo:tower:1')
      AND password_hash IS NULL
      AND btrim(coalesce(data->>'phone', '')) = ''
      AND coalesce(data->>'managedStaff', 'false') <> 'true'
    )
    ORDER BY data->>'name',id`);
  return (result.rows as { id: string; data: Actor }[]).flatMap(({ id, data }) => {
    if (!isPeopleRole(data.role)) return [];
    return [{ id, role: data.role, name: data.name, phone: data.phone ?? "", avatar: data.avatar,
      inactive: Boolean(data.disabledAt), profileComplete: profileState(data).complete,
      editable: data.managedStaff === true }];
  });
}

export async function changePerson(manager: Actor, form: FormData) {
  insist(manager.role === "manager", "فقط مدیر مجاز است");
  const action = form.get("action");
  if (action === "create") {
    const role = form.get("role");
    insist(isPeopleRole(role), "نقش معتبر نیست");
    const name = personName(form);
    const phone = mobile(String(form.get("phone") ?? ""));
    const id = `staff:${randomUUID()}`;
    const data: Actor = { id, role, name, managedStaff: true };
    await tx(async (client) => {
      await client.query("INSERT INTO accounts(id,data) VALUES($1,$2)", [id, data]);
      await setStaffLoginPhone(client, id, phone);
    });
    return "شخص ثبت شد. ورود با شماره و نقش انتخاب‌شده انجام می‌شود.";
  }
  insist(action === "edit" || action === "disable" || action === "enable", "عملیات معتبر نیست");
  const id = String(form.get("id") ?? "");
  await tx(async (client) => {
    const row = (await client.query("SELECT data FROM accounts WHERE id=$1 FOR UPDATE", [id])).rows[0];
    const data = row?.data as Actor | undefined;
    insist(data?.managedStaff === true && isPeopleRole(data.role), "این حساب از طریق لیست اشخاص قابل تغییر نیست");
    if (action === "edit") {
      const name = personName(form);
      const phone = mobile(String(form.get("phone") ?? ""));
      if (phone !== data.phone) await setStaffLoginPhone(client, id, phone);
      await client.query("UPDATE accounts SET data=data || jsonb_build_object('name',$2::text) WHERE id=$1", [id, name]);
      return;
    }
    if (action === "disable") {
      await client.query("UPDATE accounts SET data=data || jsonb_build_object('disabledAt',$2::text) WHERE id=$1", [id, new Date().toISOString()]);
      await clearStaffOtps(client, id, data.role, data.phone ?? "");
      await client.query("DELETE FROM sessions WHERE actor=$1", [id]);
    } else {
      insist(data.phone, "قبل از فعال‌سازی، شمارهٔ ورود را ثبت کن");
      await client.query("UPDATE accounts SET data=data - 'disabledAt' WHERE id=$1", [id]);
    }
  });
  return action === "edit" ? "تغییرات ذخیره شد." : action === "disable" ? "حساب غیرفعال شد." : "حساب فعال شد.";
}

function personName(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  insist(name.length >= 2 && name.length <= 100, "نام باید بین ۲ و ۱۰۰ نویسه باشد");
  return name;
}
