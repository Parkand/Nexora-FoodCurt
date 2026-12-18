import { queueNewKitchenPrints } from "./site-print";
import {notify} from "./notify";
import { randomUUID } from "node:crypto";
import { db, tx, event } from "./db";
import type { Actor, Order } from "../domain/types";
import { insist, log, advance } from "../domain/rules";
import { central, remoteCustomer } from "./sync";
import { quoteIsOpen } from "../domain/order-policy";
export const gatewayEnabled = () =>
  !!(
    process.env.BANK_ADAPTER_URL?.startsWith("https://") &&
    process.env.BANK_ADAPTER_TOKEN &&
    process.env.PAYMENT_RETURN_URL?.startsWith("https://") &&
    process.env.BANK_REDIRECT_HOST
  );
type Attempt = {
  id: string;
  order: string;
  version: number;
  amount: number;
  signature: string;
  status: "pending" | "verified" | "review";
  created: string;
  reference?: string;
};
const iso = (value: Date | string) => (value instanceof Date ? value.toISOString() : new Date(value).toISOString());
type IntentRow = { id: string; order_id: string; version: number; amount: string; signature: string; status: Attempt["status"]; created_at: Date; reference: string | null };
function attemptFrom(row: IntentRow): Attempt {
  return {
    id: row.id, order: row.order_id, version: row.version, amount: Number(row.amount),
    signature: row.signature, status: row.status, created: iso(row.created_at),
    ...(row.reference !== null ? { reference: row.reference } : {}),
  };
}
const signature = (order: Order) =>
  JSON.stringify(
    order.tickets.map((ticket) => [ticket.stall, ticket.version, ticket.lines]),
  );
async function adapter(action: string, body: unknown) {
  insist(gatewayEnabled(), "درگاه بانکی پیکربندی نشده");
  const response = await fetch(new URL(action, process.env.BANK_ADAPTER_URL), {
    method: "POST",
    headers: {
      authorization: "Bearer " + process.env.BANK_ADAPTER_TOKEN,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
  insist(response.ok, "پاسخ درگاه قابل تأیید نیست");
  return response.json();
}
export async function beginPayment(
  user: Actor,
  body: { id: string; rev: number },
): Promise<{ url: string }> {
  if (central()) return remoteCustomer(user, "gateway", body);
  insist(gatewayEnabled(), "درگاه بانکی فعال نیست");
  const attempt = await tx(async (client) => {
    const order = (
      await client.query("SELECT data FROM orders WHERE id=$1 FOR UPDATE", [
        body.id,
      ])
    ).rows[0]?.data as Order;
    insist(
      order &&
        user.role === "customer" &&
        order.phone === user.phone &&
        order.method === "gateway" &&
        order.rev === body.rev &&
        !order.paid &&
        !order.hold &&
        order.dispatch === "waiting" &&
        order.tickets.every((t) => t.state === "accepted") &&
        quoteIsOpen(order.quoteUntil),
      "پذیرش معتبر همه غرفه‌ها لازم است",
    );
    const previousRow = (await client.query<IntentRow>(
      "SELECT * FROM payment_intents WHERE order_id=$1 AND status='pending' ORDER BY created_at, id LIMIT 1",
      [order.id],
    )).rows[0];
    const previous = previousRow ? attemptFrom(previousRow) : undefined;
    if (previous) {
      insist(
        previous.signature === signature(order) &&
          previous.amount === order.total,
        "پرداخت قبلی نیازمند تطبیق است",
      );
      return previous;
    }
    const attempt: Attempt = {
      id: randomUUID(),
      order: order.id,
      version: order.rev,
      amount: order.total,
      signature: signature(order),
      status: "pending",
      created: new Date().toISOString(),
    };
    await client.query(
      "INSERT INTO payment_intents(id, order_id, version, amount, signature, status, created_at, reference) VALUES($1,$2,$3,$4,$5,$6,$7,$8)",
      [attempt.id, attempt.order, attempt.version, attempt.amount, attempt.signature, attempt.status, attempt.created, attempt.reference ?? null],
    );
    return attempt;
  });
  const created = await adapter("create", {
    idempotencyKey: attempt.id,
    amountToman: attempt.amount,
    returnUrl: process.env.PAYMENT_RETURN_URL,
  });
  const url = new URL(created.url);
  insist(
    url.protocol === "https:" && url.host === process.env.BANK_REDIRECT_HOST,
    "نشانی درگاه معتبر نیست",
  );
  return { url: url.href };
}
export async function reconcile(id: string) {
  insist(
    /^[a-f0-9-]{36}$/i.test(id) && gatewayEnabled(),
    "شناسه پرداخت معتبر نیست",
  );
  const foundRow = (await db.query<IntentRow>("SELECT * FROM payment_intents WHERE id=$1", [id])).rows[0];
  const found = foundRow ? attemptFrom(foundRow) : undefined;
  insist(found, "تلاش پرداخت یافت نشد");
  if (found.status !== "pending") return { status: found.status };
  const verified = await adapter("verify", { idempotencyKey: id });
  if (verified.status !== "settled") return { status: "unverified" };
  return recordVerified(id, verified);
}
export async function recordVerified(
  id: string,
  result: { idempotencyKey: string; amountToman: number; reference: string },
) {
  return tx(async (client) => {
    const attemptRow = (await client.query<IntentRow>("SELECT * FROM payment_intents WHERE id=$1 FOR UPDATE", [id])).rows[0];
    const attempt = attemptRow ? attemptFrom(attemptRow) : undefined;
    insist(attempt, "مرجع پرداخت یافت نشد");
    if (attempt.status !== "pending") return { status: attempt.status };
    insist(
      result.idempotencyKey === id &&
        typeof result.reference === "string" &&
        result.reference.length >= 4,
      "مرجع بانکی تطبیق ندارد",
    );
    const order = (
      await client.query("SELECT data FROM orders WHERE id=$1 FOR UPDATE", [
        attempt.order,
      ])
    ).rows[0].data as Order;
    const previousStarts = new Map(order.tickets.map(t => [t.stall, t.started]));
    const now = new Date().toISOString();
    const unique = await client.query(
      "INSERT INTO payment_refs VALUES('gateway',$1,$2) ON CONFLICT DO NOTHING",
      [result.reference, order.id],
    );
    const valid =
      unique.rowCount === 1 &&
      Number.isSafeInteger(result.amountToman) &&
      result.amountToman === attempt.amount &&
      order.total === attempt.amount &&
      signature(order) === attempt.signature &&
      !order.hold &&
      !order.paid &&
      order.dispatch === "waiting" &&
      quoteIsOpen(order.quoteUntil, Date.parse(now)) &&
      order.tickets.every((t) => t.state === "accepted");
    attempt.reference = result.reference;
    attempt.status = valid ? "verified" : "review";
    if (valid) {
      order.paid = true;
      order.paidAmount = attempt.amount;
      order.payRef = result.reference;
      advance(order, now);
    } else {
      order.hold = "پرداخت وصول‌شده نیازمند تطبیق مالی است";
      await client.query(
        "INSERT INTO bank_reviews(id, order_code, reference, amount, expected, at) VALUES($1,$2,$3,$4,$5,$6)",
        [attempt.id, order.code, result.reference, result.amountToman, attempt.amount, now],
      );
      await notify(client,"operations",order.hold+" · "+order.code,"/operations?code="+order.code);
    }
    log(
      order,
      { id: "bank", role: "finance", name: "تطبیق بانکی" },
      valid ? "وصول درگاه" : "صف رسیدگی مالی",
      result.reference,
    );
    order.rev++;
    await client.query("UPDATE payment_intents SET status=$2, reference=$3 WHERE id=$1", [id, attempt.status, attempt.reference ?? null]);
    await queueNewKitchenPrints(client, order, previousStarts);
    await client.query("UPDATE orders SET data=$1,rev=$2 WHERE id=$3", [
      order,
      order.rev,
      order.id,
    ]);
    await event(client, "order", order.id, order.rev, order);
    return { status: attempt.status };
  });
}
