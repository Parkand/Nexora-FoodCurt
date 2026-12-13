import { actors } from "./demo";
import type { Actor,Role } from "./types";
export const roleNames:Record<Role,string>={service:"سالندار و خدمات",manager:"مدیر",operations:"کال‌سنتر",stall:"غرفه",finance:"امور مالی",customer:"مشتری",courier:"پیک",hygiene:"بهداشت",tower:"مدیر برج"};
export const serviceDemo:Actor={id:"demo:service:1",role:"service",name:"نیما رضایی",firstName:"نیما",lastName:"رضایی"};
export type DemoAccountOption = Pick<Actor, "id" | "name" | "role">;
export const testAccounts:Actor[]=[...actors.filter(actor=>actor.role!=="stall"),
 serviceDemo,
 {id:"demo:hygiene:1",role:"hygiene",name:"کارشناس بهداشت آزمایشی",firstName:"کارشناس",lastName:"بهداشت"},
 {id:"demo:tower:1",role:"tower",name:"مدیر برج آزمایشی",firstName:"مدیر",lastName:"برج"},
 {id:"demo:customer:1",role:"customer",name:"سروش",phone:"09000000001"},
 {id:"demo:customer:2",role:"customer",name:"تارا",phone:"09000000002"}];
export const testLanding:Record<Role,string>={service:"/tasks",manager:"/workspace",operations:"/operations",stall:"/kitchen",finance:"/finance",customer:"/",courier:"/courier",hygiene:"/workspace",tower:"/workspace"};
