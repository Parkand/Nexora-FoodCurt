import { cookies, headers } from "next/headers";
import { localDemoSwitchAllowed } from "../domain/demo-switch";
import { markLocalDemoProfile } from "../domain/profile";
import { db, hash, tx } from "./db";
import { insertSession, newSessionToken } from "./session-store";
import { insist } from "../domain/rules";
import { verifyPassword } from "./password";
import type { Actor } from "../domain/types";
export const isDemo = () =>
  process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "1";
const demoSessionPrefix = "demo:";
type StoredActor = Omit<Actor, "role"> & { role: Actor["role"] | "pos-cashier" };
export async function actor(allowPosCashier = false) {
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
  const result = await db.query<{ data: StoredActor }>(
    `SELECT a.data FROM accounts a JOIN sessions s ON s.actor=a.id
     WHERE s.hash=$1 AND s.expires>now() AND COALESCE(a.data->>'disabledAt','')=''
       AND (NOT $2::boolean OR (a.password_hash IS NULL AND coalesce(a.data->>'managedStaff','false')='false'))
       AND ${allowPosCashier && !demoSession && process.env.NODE_ROLE !== "central" ? `(a.data->>'role'<>'pos-cashier' OR EXISTS (
         SELECT 1 FROM stall_pos_cashiers m WHERE m.account_id=a.id AND m.active))` : `a.data->>'role'<>'pos-cashier'`}`,
    [hash(token), demoSession],
  );
  const stored = result.rows[0]?.data;
  if (!stored) return null;
  if (stored.role === "pos-cashier") return { ...stored, role: "customer" as const, posCashier: true as const };
  const user = stored as Actor;
  if (demoSession) markLocalDemoProfile(user);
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
  const isCashier = row?.data.role === "pos-cashier" && process.env.NODE_ROLE !== "central";
  insist(row && !row.data.disabledAt && (isCashier || (row.data.role !== "pos-cashier" && !row.data.managedStaff)), "اطلاعات ورود معتبر نیست");
  insist(
    verifyPassword(
      row.password_hash,
      password,
      row.data.role,
      false, // Passwordless demo uses the separate, local-only test account path.
    ),
    "اطلاعات ورود معتبر نیست",
  );
  if (isCashier) {
    const token = await tx(async (c) => {
      const member = (await c.query("SELECT 1 FROM stall_pos_cashiers WHERE account_id=$1 AND active FOR SHARE", [id])).rows[0];
      const account = (await c.query("SELECT 1 FROM accounts WHERE id=$1 AND password_hash=$2 AND data->>'role'='pos-cashier' AND COALESCE(data->>'disabledAt','')='' FOR SHARE", [id, row.password_hash])).rows[0];
      insist(member && account, "اطلاعات ورود معتبر نیست");
      return insertSession(c, id);
    });
    await setSessionCookie(token);
    return { id, name: row.data.name, role: "pos-cashier" };
  }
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
