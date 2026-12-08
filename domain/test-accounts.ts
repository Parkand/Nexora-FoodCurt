import { actors } from "./demo";
import type { Actor,Role } from "./types";
export const roleNames:Record<Role,string>={manager:"مدیر",operations:"کال‌سنتر",stall:"غرفه",finance:"امور مالی",customer:"مشتری",courier:"پیک"};
export const testAccounts:Actor[]=[...actors.filter(actor=>actor.role!=="stall"),
 {id:"demo:customer:1",role:"customer",name:"سروش",phone:"09000000001"},
 {id:"demo:customer:2",role:"customer",name:"تارا",phone:"09000000002"}];
export const testLanding:Record<Role,string>={manager:"/workspace",operations:"/operations",stall:"/kitchen",finance:"/finance",customer:"/",courier:"/courier"};
