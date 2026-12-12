import { randomBytes } from "node:crypto";
import { hash } from "./db";
import type { Conn } from "./db";

/** Session persistence lives here so OTP verification can insert a session
 * inside the same transaction without importing next/headers. */
export function newSessionToken() {
  return randomBytes(32).toString("hex");
}

export async function insertSession(
  client: Pick<Conn, "query">,
  id: string,
  token = newSessionToken(),
) {
  await client.query(
    "INSERT INTO sessions VALUES($1,$2,now()+interval '10 hours')",
    [hash(token), id],
  );
  return token;
}
