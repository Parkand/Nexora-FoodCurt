import { randomInt } from "node:crypto";
import { hash, tx, put } from "./db";
import { beginSession, isDemo, limit } from "./session";
import { mobile, insist } from "../domain/rules";
export async function otp(raw: string, code?: string) {
  const phone = mobile(raw);
  await limit("otp:" + phone, 12);
  if (!code) {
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
    await tx((client) =>
      put(client, "otp", phone, {
        digest: hash(phone + value),
        until: Date.now() + 120000,
      }),
    );
    return { message: isDemo() ? "کد آزمایشی: " + value : "کد ارسال شد" };
  }
  await tx(async (client) => {
    const stored = (
      await client.query(
        "DELETE FROM objects WHERE kind='otp' AND id=$1 RETURNING data",
        [phone],
      )
    ).rows[0]?.data;
    insist(
      stored &&
        stored.until > Date.now() &&
        stored.digest === hash(phone + code),
      "کد معتبر نیست",
    );
    await client.query(
      "INSERT INTO accounts(id,data) VALUES($1,$2) ON CONFLICT DO NOTHING",
      [
        "phone:" + phone,
        { id: "phone:" + phone, name: "مشتری", role: "customer", phone },
      ],
    );
  });
  await beginSession("phone:" + phone);
  return { verified: true };
}
