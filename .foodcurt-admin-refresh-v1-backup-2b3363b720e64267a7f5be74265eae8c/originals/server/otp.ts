import { randomInt } from "node:crypto";
import { staffIdentityMatches } from "../domain/access";
import {
  otpRecord,
  otpStorageKey,
  otpValid,
  parseOtpScope,
  type StoredOtp,
} from "../domain/otp";
import { profileState } from "../domain/profile";
import { insist, mobile } from "../domain/rules";
import { testLanding } from "../domain/test-accounts";
import type { Actor } from "../domain/types";
import { db, put, tx } from "./db";
import { beginSession, isDemo, limit, setSessionCookie } from "./session";
import { staffOtpLogin, staffOwner } from "./staff-otp";

export async function otp(
  raw: string,
  code?: string,
  scopeInput?: unknown,
  roleInput?: unknown,
) {
  const phone = mobile(raw);
  const scope = parseOtpScope(scopeInput, roleInput);
  const key = otpStorageKey(scope, phone);
  await limit("otp:" + key, 12);

  if (!code) {
    let ownerId: string | undefined;
    if (scope.kind === "staff") {
      // Staff codes are only sent to an already registered phone + role pair.
      // The response stays generic so it does not reveal whether the pair exists.
      const found = await db.query(
        "SELECT id,data FROM accounts WHERE data->>'role'=$1 AND data->>'phone'=$2 LIMIT 2",
        [scope.role, phone],
      );
      const owners = found.rows as { id: string; data: Actor }[];
      if (
        owners.length !== 1 ||
        !staffIdentityMatches(owners[0].data, scope.role, phone)
      )
        return { message: "کد ارسال شد" };
      ownerId = owners[0].id;
    }

    const value = String(randomInt(100000, 1000000));
    if (!isDemo()) {
      const url = process.env.SMS_ENDPOINT;
      insist(
        url?.startsWith("https://") && process.env.SMS_TOKEN,
        "سرویس پیامک فعال نیست",
      );
      const result = await fetch(url!, {
        method: "POST",
        headers: {
          authorization: "Bearer " + process.env.SMS_TOKEN,
          "content-type": "application/json",
        },
        body: JSON.stringify({ to: phone, message: "کد ورود: " + value }),
        signal: AbortSignal.timeout(5000),
      });
      insist(result.ok, "ارسال پیامک انجام نشد");
    }

    let stored = false;
    await tx(async (client) => {
      if (scope.kind === "staff") {
        // Re-check under the account lock: a concurrent phone change must not
        // leave a code bound to an account that no longer owns the number.
        const owner = await staffOwner(client, scope, phone, ownerId!);
        if (!owner) return;
      }
      await put(
        client,
        "otp",
        key,
        otpRecord(scope, key, value, Date.now(), ownerId),
      );
      stored = true;
    });
    return {
      message: isDemo() && stored ? "کد آزمایشی: " + value : "کد ارسال شد",
    };
  }

  if (scope.kind === "staff") {
    let account: Actor | undefined;
    let token = "";
    await tx(async (client) => {
      const result = await staffOtpLogin(client, scope, phone, key, code);
      account = { ...result.account.data, id: result.account.id };
      token = result.token;
    });
    const signedIn = account;
    insist(signedIn && token, "حساب معتبر نیست");
    await setSessionCookie(token);
    return {
      verified: true,
      next: profileState(signedIn).complete
        ? testLanding[signedIn.role]
        : "/profile?required=1",
    };
  }

  let account: Actor | undefined;
  await tx(async (client) => {
    const stored = (
      await client.query(
        "DELETE FROM objects WHERE kind='otp' AND id=$1 RETURNING data",
        [key],
      )
    ).rows[0]?.data as StoredOtp | undefined;
    insist(otpValid(stored, scope, key, code), "کد معتبر نیست");

    await client.query(
      "INSERT INTO accounts(id,data) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [
        "phone:" + phone,
        { id: "phone:" + phone, name: "مشتری", role: "customer", phone },
      ],
    );
    account = {
      id: "phone:" + phone,
      name: "مشتری",
      role: "customer",
      phone,
    };
  });

  const signedIn = account;
  insist(signedIn, "حساب معتبر نیست");
  await beginSession(signedIn.id);
  return { verified: true };
}
