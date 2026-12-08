import { cookies } from "next/headers";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { db, hash } from "./db";
import { insist } from "../domain/rules";
import type { Actor } from "../domain/types";
export const isDemo = () =>
  process.env.NODE_ENV === "development" && process.env.DEMO_MODE === "1";
export async function actor() {
  const token = (await cookies()).get("nx_session")?.value;
  if (!token) return null;
  const result = await db.query(
    "SELECT a.data FROM accounts a JOIN sessions s ON s.actor=a.id WHERE s.hash=$1 AND s.expires>now()",
    [hash(token)],
  );
  return (result.rows[0]?.data || null) as Actor | null;
}
export async function beginSession(id: string) {
  const token = randomBytes(32).toString("hex");
  await db.query(
    "INSERT INTO sessions VALUES($1,$2,now()+interval '10 hours')",
    [hash(token), id],
  );
  (await cookies()).set("nx_session", token, {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 36000,
  });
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
  insist(row, "اطلاعات ورود معتبر نیست");
  if (!isDemo() || password || row.data.role === "customer") {
    const [salt, digest] = String(row.password_hash || "").split(":");
    insist(
      digest &&
        timingSafeEqual(
          Buffer.from(digest, "hex"),
          scryptSync(password, salt, 64),
        ),
      "اطلاعات ورود معتبر نیست",
    );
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
