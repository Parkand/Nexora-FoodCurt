import { serviceDemo, testLanding } from "../domain/test-accounts";
import { beginDemoSession, isDemo, limit, logout } from "./session";
import { insist } from "../domain/rules";
import { demoAccountMatches, localDemoSwitchAllowed } from "../domain/demo-switch";
import { demoAccounts, prepareDemoAccount } from "./demo-account-directory";

export async function ensureServiceDemo() {
  if (isDemo()) await prepareDemoAccount(serviceDemo);
}

export function canSwitchDemoRequest(request: Request) {
  return localDemoSwitchAllowed(isDemo(), {
    host: request.headers.get("host"),
    forwardedHost: request.headers.get("x-forwarded-host"),
    urlHost: new URL(request.url).host,
  });
}

export async function availableAccounts(request: Request) {
  insist(canSwitchDemoRequest(request), "تغییر حساب فقط در محیط آزمایشی محلی مجاز است");
  return demoAccounts();
}

export async function switchTestAccount(request: Request, id: unknown, staffOnly = false) {
  insist(canSwitchDemoRequest(request), "ورود آزمایشی فقط روی همین رایانه مجاز است");
  insist(typeof id === "string" && id.length > 0 && id.length <= 200, "حساب آزمایشی معتبر نیست");
  const target = (await demoAccounts()).find(account => account.id === id && (!staffOnly || account.role !== "customer"));
  insist(target, "حساب آزمایشی معتبر نیست");
  await limit("demo-account:" + id, 30);
  const stored = await prepareDemoAccount(target);
  insist(demoAccountMatches(target, stored), "این حساب آزمایشی در دسترس نیست");
  await logout();
  await beginDemoSession(target.id);
  return { path: testLanding[target.role] };
}
