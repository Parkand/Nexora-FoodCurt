import { cookies, headers } from "next/headers";
import { localDemoSwitchAllowed } from "../domain/demo-switch";
import { markLocalDemoProfile } from "../domain/profile";
import { db, hash } from "./db";
import { insertSession, newSessionToken } from "./session-store";
import { insist } from "../domain/rules";
import { verifyPassword } from "./password";
import type { Actor } from "../domain/types";
export const isDemo = () =>
  process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "1";
const demoSessionPrefix = "demo:";
export async function actor() {
  const token = (await cookies()).get("nx_session")?.value;
  if (!token) return null;
  const demoSession = token.startsWith(demoSessionPrefix);
  if (demoSession) {
    const requestHeaders = await headers();
    if (!localDemoSwitchAllowed(isDemo(), {
      host: requestHeaders.get("host"),
      forwardedHost: requestHeaders.get("x-forwarded-host"),
    })) return null;
  }
  const result = await db.query<{ data: Actor }>(
    `SELECT a.data FROM accounts a JOIN sessions s ON s.actor=a.id
     WHERE s.hash=$1 AND s.expires>now() AND COALESCE(a.data->>'disabledAt','')=''
       AND (NOT $2::boolean OR (a.password_hash IS NULL AND coalesce(a.data->>'managedStaff','false')='false'))`,
    [hash(token), demoSession],
  );
  const user = result.rows[0]?.data ?? null;
  if (user && demoSession) markLocalDemoProfile(user);
  return user;
}
export async function setSessionCookie(token: string) {
  (await cookies()).set("nx_session", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 36000,
  });
}
export async function beginSession(id: string) {
  const token = await insertSession(db, id);
  await setSessionCookie(token);
}
export async function beginDemoSession(id: string) {
  insist(isDemo(), "ورود آزمایشی فقط در محیط توسعه مجاز است");
  const token = await insertSession(db, id, demoSessionPrefix + newSessionToken());
  await setSessionCookie(token);
}
export async function limit(key: string, max: number) {
  const result = await db.query(
    "INSERT INTO attempts VALUES($1,1,now()+interval '10 minutes') ON CONFLICT(key) DO UPDATE SET count=CASE WHEN attempts.until_at<now() THEN 1 ELSE attempts.count+1 END,until_at=CASE WHEN attempts.until_at<now() THEN excluded.until_at ELSE attempts.until_at END RETURNING count",
    [hash(key)],
  );
  insist(result.rows[0].count <= max, "تعداد تلاش بیش از حد است");
}
export async function login(id: string, password: string) {
  await limit("login:" + id, 30);
  const row = (await db.query("SELECT * FROM accounts WHERE id=$1", [id]))
    .rows[0];
  insist(row && !row.data.disabledAt && !row.data.managedStaff, "اطلاعات ورود معتبر نیست");
  insist(
    verifyPassword(
      row.password_hash,
      password,
      row.data.role,
      false, // Passwordless demo uses the separate, local-only test account path.
    ),
    "اطلاعات ورود معتبر نیست",
  );
  await beginSession(id);
  return row.data as Actor;
}
export async function logout() {
  const jar = await cookies();
  const token = jar.get("nx_session")?.value;
  if (token)
    await db.query("DELETE FROM sessions WHERE hash=$1", [hash(token)]);
  jar.delete("nx_session");
}
