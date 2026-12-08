import { requireRole, directory } from "./workspace";
import { catalog } from "./catalog";
import { isDemo } from "./session";
import { list } from "./orders";
import type { Role } from "../domain/types";
export async function board(roles: Role[], code = "") {
  const user = await requireRole(roles),
    [data, initial, staff] = await Promise.all([
      catalog(),
      list(user),
      ["manager", "operations"].includes(user.role)
        ? directory()
        : Promise.resolve([]),
    ]);
  return {
    user,
    initial,
    names: Object.fromEntries(
      data.stalls.map((stall) => [stall.id, stall.name]),
    ),
    drivers: staff.filter((a) => a.role === "courier"),
    dishes: data.dishes,
    demo: isDemo(),
    seconds: data.settings.seconds,
    code,
  };
}
