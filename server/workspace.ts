import { redirect } from "next/navigation";
import { actor } from "./session";
import { db } from "./db";
import { profileState } from "../domain/profile";
import type { Role, Actor } from "../domain/types";
export async function requireRole(
  roles?: Role[],
  options?: { allowIncomplete?: boolean },
) {
  const user = await actor();
  if (!user) redirect("/login");
  if (!options?.allowIncomplete && !profileState(user).complete)
    redirect("/profile?required=1");
  if (roles && !roles.includes(user.role)) redirect("/workspace");
  return user;
}
export async function directory() {
  return (
    await db.query(
      "SELECT data FROM accounts WHERE data->>'role' NOT IN ('customer') ORDER BY id",
    )
  ).rows.map((row) => row.data as Actor);
}
