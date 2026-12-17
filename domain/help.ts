import lessons from "./help-lessons.json";
import { staffLoginRoles } from "./access";
import type { Actor } from "./types";

export type Lesson = typeof lessons[number];
export function helpFor(user:Actor|null, cashier=false){
  const role = cashier ? "cashier" : user?.role ?? "guest";
  return lessons.filter(item=>{
    if(role==="manager")return true;
    if(item.path==="/admin"&&!user?.decide)return false;
    if(item.group==="استند")return true;
    return item.roles.includes(role)||Boolean(user&&!cashier&&staffLoginRoles.includes(user.role)&&item.roles.includes("staff"));
  });
}
export const helpAliases:Record<string,string>={
  "/admin/location":"/settings",
  "/settings/kiosk-devices":"/settings",
  "/settings/kiosk-payments":"/settings",
};
