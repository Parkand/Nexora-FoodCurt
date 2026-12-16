import { randomUUID } from "node:crypto";
import { db, tx, put } from "./db";
import { cashierOverview, posStall } from "./stall-pos";
import { posCheck, posKey } from "@/domain/stall-pos";
import { staffRoles, type StaffPerson, type StaffRole } from "@/domain/stall-people";
import type { Actor } from "@/domain/types";

const kind = "stall-person";
function checkOwner(user: Actor) {
  posCheck(user.role === "stall" && user.stall, "فقط مسئول همان غرفه مجاز است");
}
export async function peopleOverview(user: Actor) {
  checkOwner(user);
  const stall = await posStall(user);
  const [people, cashiers] = await Promise.all([
    db.query<{data: StaffPerson}>("SELECT data FROM objects WHERE kind=$1 AND data->>'stall'=$2 ORDER BY data->>'name',id", [kind, stall.id]),
    cashierOverview(user),
  ]);
  return { people: people.rows.map(({data: {id, name, role}}) => ({id, name, role})), ...cashiers };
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
    const person = { id: id ?? randomUUID(), name, role };
    if (id) {
      const result = await c.query("UPDATE objects SET data=$4 WHERE kind=$1 AND id=$2 AND data->>'stall'=$3 RETURNING id", [kind,id,stall.id,{...person,stall:stall.id}]);
      posCheck(result.rows.length, "شخص در این غرفه یافت نشد");
    } else {
      await put(c,kind,person.id,{...person,stall:stall.id});
    }
    return person;
  });
}
export async function removePerson(user: Actor, id: unknown) {
  checkOwner(user);
  posCheck(typeof id === "string" && posKey.test(id), "شناسهٔ شخص معتبر نیست");
  return tx(async c => {
    const stall = await posStall(user, c);
    const result = await c.query("DELETE FROM objects WHERE kind=$1 AND id=$2 AND data->>'stall'=$3 RETURNING id", [kind,id,stall.id]);
    posCheck(result.rows.length, "شخص در این غرفه یافت نشد");
    return { id };
  });
}
