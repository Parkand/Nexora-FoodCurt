import type { StoredOtp } from "../domain/otp";
import type { Conn } from "./db";

type Query = Pick<Conn, "query">;

type OtpRow = {
  digest: string;
  until: string | number;
  scope: string | null;
  role: string | null;
  accountId: string | null;
};

const columns = `digest, until, scope, role, account_id AS "accountId"`;

function toStored(row: OtpRow | undefined): StoredOtp | undefined {
  if (!row) return undefined;
  return {
    digest: row.digest,
    until: Number(row.until),
    ...(row.scope ? { scope: row.scope as StoredOtp["scope"] } : {}),
    ...(row.role ? { role: row.role as StoredOtp["role"] } : {}),
    ...(row.accountId ? { accountId: row.accountId } : {}),
  };
}

export async function readOtp(client: Query, key: string) {
  const row = (
    await client.query<OtpRow>(`SELECT ${columns} FROM otp_codes WHERE key=$1`, [
      key,
    ])
  ).rows[0];
  return toStored(row);
}

export async function takeOtp(client: Query, key: string) {
  const row = (
    await client.query<OtpRow>(
      `DELETE FROM otp_codes WHERE key=$1 RETURNING ${columns}`,
      [key],
    )
  ).rows[0];
  return toStored(row);
}

export async function saveOtp(
  client: Query,
  key: string,
  stored: StoredOtp,
) {
  await client.query(
    `INSERT INTO otp_codes(key, digest, until, scope, role, account_id)
     VALUES($1,$2,$3,$4,$5,$6)
     ON CONFLICT (key) DO UPDATE SET
       digest=EXCLUDED.digest,
       until=EXCLUDED.until,
       scope=EXCLUDED.scope,
       role=EXCLUDED.role,
       account_id=EXCLUDED.account_id`,
    [
      key,
      stored.digest,
      stored.until,
      stored.scope ?? null,
      stored.role ?? null,
      stored.accountId ?? null,
    ],
  );
}

export async function removeOtp(client: Query, key: string) {
  await client.query("DELETE FROM otp_codes WHERE key=$1", [key]);
}

export async function removeOtpForAccount(client: Query, accountId: string) {
  await client.query("DELETE FROM otp_codes WHERE account_id=$1", [accountId]);
}
