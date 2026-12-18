import { randomUUID } from "node:crypto";
import { db, tx } from "./db";
import { cashierOverview, posStall } from "./stall-pos";
import { posCheck, posKey } from "@/domain/stall-pos";
import { staffRoles, type StaffPerson, type StaffRole } from "@/domain/stall-people";
import type { Actor } from "@/domain/types";

function checkOwner(user: Actor) {
  posCheck(user.role === "stall" && user.stall, "فقط مسئول همان غرفه مجاز است");
}
export async function peopleOverview(user: Actor) {
  checkOwner(user);
  const stall = await posStall(user);
  const [people, cashiers] = await Promise.all([
    db.query<{ id: string; name: string; role: StaffRole }>("SELECT id, name, role FROM stall_people WHERE stall_id=$1 ORDER BY name, id", [stall.id]),
    cashierOverview(user),
  ]);
  return { people: people.rows.map(({id, name, role}) => ({id, name, role})), ...cashiers };
}
export async function savePerson(user: Actor, raw: unknown) {
  checkOwner(user);
  const data = raw as Record<string, unknown> | null;
  const name = typeof data?.name === "string" ? data.name.trim() : "";
  const role = data?.role as StaffRole;
  const id = data?.id;
  posCheck(name.length >= 3 && name.length <= 80 && staffRoles.includes(role), "نام یا نقش شخص معتبر نیست");
  posCheck(id === undefined || (typeof id === "string" && posKey.test(id)), "شناسهٔ شخص معتبر نیست");
  return tx(async c => {
    const stall = await posStall(user, c);
    const person: StaffPerson = { id: (id as string | undefined) ?? randomUUID(), name, role };
    if (id) {
      const result = await c.query("UPDATE stall_people SET name=$3, role=$4 WHERE id=$1 AND stall_id=$2 RETURNING id", [person.id, stall.id, person.name, person.role]);
      posCheck(result.rows.length, "شخص در این غرفه یافت نشد");
    } else {
      await c.query("INSERT INTO stall_people(id, stall_id, name, role) VALUES($1,$2,$3,$4)", [person.id, stall.id, person.name, person.role]);
    }
    return person;
  });
}
export async function removePerson(user: Actor, id: unknown) {
  checkOwner(user);
  posCheck(typeof id === "string" && posKey.test(id), "شناسهٔ شخص معتبر نیست");
  return tx(async c => {
    const stall = await posStall(user, c);
    const result = await c.query("DELETE FROM stall_people WHERE id=$1 AND stall_id=$2 RETURNING id", [id, stall.id]);
    posCheck(result.rows.length, "شخص در این غرفه یافت نشد");
    return { id };
  });
}
