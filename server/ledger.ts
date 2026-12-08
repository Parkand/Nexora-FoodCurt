import { randomUUID } from "node:crypto";
import { db, tx, event, put } from "./db";
import type { Actor } from "../domain/types";
import { insist } from "../domain/rules";
export type Entry = {
  id: string;
  type: "payout" | "adjustment";
  month: string;
  stall: string;
  amount: number;
  reference: string;
  date: string;
  by: string;
  reason: string;
};
export async function entry(user: Actor, b: Entry) {
  insist(["manager", "finance"].includes(user.role), "مجوز مالی لازم است");
  insist(
    ["payout", "adjustment"].includes(b.type) &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(b.month) &&
      Number.isSafeInteger(b.amount) &&
      (b.type === "payout" ? b.amount > 0 : b.amount !== 0) &&
      b.reference.trim().length >= 3 &&
      b.reason.trim(),
    "مبلغ، مرجع و شرح معتبر الزامی است",
  );
  return tx(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "period:" + b.month,
    ]);
    insist(
      !(
        await client.query(
          "SELECT 1 FROM objects WHERE kind='statement' AND id=$1",
          [b.month],
        )
      ).rowCount,
      "اصلاح دوره بسته باید در دوره باز با ارجاع به سند اصلی ثبت شود",
    );
    insist(
      (
        await client.query(
          "SELECT 1 FROM objects WHERE kind='stall' AND id=$1",
          [b.stall],
        )
      ).rowCount,
      "غرفه معتبر نیست",
    );
    const item: Entry = {
      id: randomUUID(),
      type: b.type,
      month: b.month,
      stall: b.stall,
      amount: b.amount,
      reference: b.reference.trim(),
      reason: b.reason.trim(),
      date: new Date().toISOString(),
      by: user.name,
    };
    await client.query("INSERT INTO objects VALUES('ledger',$1,$2)", [
      item.type + ":" + item.reference,
      item,
    ]);
    await event(client, "ledger", item.id, 1, item);
    return { ok: true };
  });
}
