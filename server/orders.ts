import { queueNewKitchenPrints } from "./site-print";
import { deliveryQuote } from "./delivery-quote";
import { readTransferCard } from "./transfer-card";
import { gatewayEnabled } from "./gateway";
import { central, remoteCustomer } from "./sync";
import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { chooseTrackingCode, isTrackingCode } from "../domain/tracking-code";
import { orderTimeZone } from "../domain/order-date";
import { receiptStatusReason, validReceiptRating } from "../domain/receipt-review";
import { operationsRoles } from "../domain/navigation";
import { orderScope } from "../domain/access";
import {
  advance,
  canDecide,
  insist,
  membership,
  mobile,
  log,
  transition,
} from "../domain/rules";
import { isDeliveryPoint } from "../domain/types";
import type {
  DeliveryPoint,
  Order,
  Actor,
  Command,
  Dish,
  Ticket,
  Payment,
  Stall,
} from "../domain/types";
import { db, tx, event, hash, put, type Conn } from "./db";
import { isDemo } from "./session";
import { kioskDevice } from "./kiosk-device";
import { readPaymentSettings } from "./channel-payments";
import { readOrderExpiry } from "./order-policy";
import { orderDeadline, prepMinutes, quoteIsOpen } from "../domain/order-policy";
export type Basket = {
  key: string;
  customer: string;
  phone: string;
  mode: "delivery" | "pickup";
  address: string;
  deliveryPoint?: DeliveryPoint;
  expectedFee?: number;
  method: Payment;
  lines: { id: string; qty: number }[];
};
async function tickets(client: Conn, lines: Basket["lines"], mode: string) {
  insist(
    Array.isArray(lines) && lines.length > 0 && lines.length <= 80,
    "سبد غذا خالی یا نامعتبر است",
  );
  const groups = new Map<string, Ticket>(),
    ids = new Set<string>();
  const stalls = (await client.query("SELECT data FROM objects WHERE kind='stall' ORDER BY id FOR SHARE")).rows.map(row => row.data as Stall),
    now = new Date().toISOString();
  for (const line of lines) {
    insist(
      !ids.has(line.id) &&
        Number.isInteger(line.qty) &&
        line.qty > 0 &&
        line.qty <= 99,
      "تعداد نامعتبر",
    );
    ids.add(line.id);
    const dish = (
      await client.query("SELECT data FROM dishes WHERE id=$1 FOR SHARE", [
        line.id,
      ])
    ).rows[0]?.data as Dish;
    insist(dish?.available, "غذا موجود نیست");
    const stall = stalls.find((item) => item.id === dish.stall);
    insist(
      stall &&
        membership(stall, mode, now) &&
        (!stall.until || stall.until <= now),
      "غرفه سفارش جدید نمی‌پذیرد",
    );
    const ticket: Ticket = groups.get(stall.id) || {
      stall: stall.id,
      state: "review",
      version: 1,
      lines: [],
    };
    ticket.lines.push({
      id: dish.id,
      qty: line.qty,
      minutes: prepMinutes(dish.minutes),
      price: dish.price,
      title: dish.title,
      stall: stall.id,
    });
    groups.set(stall.id, ticket);
  }
  return [...groups.values()];
}
export function view(order: Order, user: Actor) {
  const { token, phone, address, audit, staffRating, statusReason, ...safe } = order;
  if (user.role === "stall")
    return {
      id: order.id,
      rev: order.rev,
      code: order.code,
      created: order.created,
      due: order.due,
      quoteUntil: order.quoteUntil,
      hold: order.hold,
      formal: order.formal,
      dispatch: order.dispatch,
      tickets: order.tickets.filter((ticket) => ticket.stall === user.stall),
    };
  return {
    ...safe,
    phone: user.role === "customer" ? undefined : phone,
    address,
    audit: ["manager", "operations", "finance"].includes(user.role)
      ? audit
      : undefined,
  };
}
function deviceRequestKey(device: string, key: string) {
  const digest = hash(`kiosk:${device}:${key}`);
  return `${digest.slice(0, 8)}-${digest.slice(8, 12)}-8${digest.slice(13, 16)}-8${digest.slice(17, 20)}-${digest.slice(20, 32)}`;
}
type CheckoutReceipt = { code: string; trackingCode?: string; simulatedPaymentPaid?: true };

function checkoutReceipt(order: Order): CheckoutReceipt {
  return {
    code: order.code,
    trackingCode: order.trackingCode,
    ...(order.method === "gateway" && order.paid && order.payRef?.startsWith("DEMO-")
      ? { simulatedPaymentPaid: true as const }
      : {}),
  };
}

export async function checkout(
  user: Actor,
  input: Basket,
  kiosk?: { credential: string; total: number },
): Promise<CheckoutReceipt> {
  if (!kiosk && central()) return remoteCustomer(user, "checkout", input);
  const phone = mobile(input.phone);
  const paymentMethod = input.method;
  insist(input.mode !== "delivery" || (isDeliveryPoint(input.deliveryPoint) && typeof input.address === "string" && input.address.trim().length >= 6),
    "مقصد روی نقشه و نشانی تحویل لازم است");
  insist(
    (kiosk || user.role === "customer" && user.phone === phone),
    "شماره مشتری تأیید نشده",
  );
  insist(
    ["pickup", "delivery"].includes(input.mode) &&
    (paymentMethod === "gateway" || paymentMethod === "transfer" || paymentMethod === "cashier") &&
    (input.method !== "cashier" || input.mode === "pickup"),
    "گزینه نامعتبر",
  );
  insist(
    input.method !== "gateway" || isDemo() || gatewayEnabled(),
    "درگاه فعال نیست",
  );
  if (input.method === "transfer") {
    insist(/^\d{16}$/.test((await readTransferCard()).replace(/[\s-]/g, "")), "کارت مقصد تنظیم نشده است");
  }
  insist(
    input.customer?.trim() && input.customer.length <= 80,
    "نام را وارد کنید",
  );
  return tx(async (client) => {
    const device = kiosk ? await kioskDevice(kiosk.credential, client) : null;
    insist(!kiosk || device, "مجوز دستگاه معتبر نیست");
    insist(typeof input.key === "string" && (device ? /^[a-f0-9]{32}$/.test(input.key) : /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(input.key)), "کلید ثبت نامعتبر است");
    const key = device ? deviceRequestKey(device, input.key) : input.key.toLowerCase();
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [key]);
    const existing = (
      await client.query("SELECT data FROM orders WHERE request_key=$1", [key])
    ).rows[0]?.data;
    if (existing) {
      insist(existing.phone === phone && (kiosk ? existing.kioskDeviceId === device && existing.total === kiosk.total && existing.method === input.method && existing.mode === input.mode : !existing.kioskDeviceId), "درخواست نامعتبر");
      return checkoutReceipt(existing);
    }
    const config = await readPaymentSettings(client);
    insist(config[kiosk ? "kiosk" : "site"][paymentMethod], "این روش پرداخت فعال نیست");
    const quote = input.mode === "delivery" ? await deliveryQuote(input.deliveryPoint, client) : null;
    insist(!quote || quote.fee === input.expectedFee, "کرایه تغییر کرده است؛ مقصد را دوباره تأیید کنید");
    const groups = await tickets(client, input.lines, input.mode);
    const expiryMinutes = await readOrderExpiry(client);
    const created = new Date().toISOString();
    const fee = quote?.fee ?? 0,
      restricted =
        input.mode === "delivery" &&
        !!(
          await client.query(
            "SELECT 1 FROM objects WHERE kind='restriction' AND id=$1 AND data->>'active'='true'",
            [phone],
          )
        ).rowCount;
    const order: Order = {
      id: randomUUID(),
      token: randomBytes(32).toString("hex"),
      code: randomBytes(6).toString("hex").toUpperCase(),
      customer: input.customer,
      phone,
      address: input.mode === "pickup" ? "" : input.address,
      ...(input.mode === "delivery" && input.deliveryPoint && {
        deliveryPoint: { lat: input.deliveryPoint.lat, lng: input.deliveryPoint.lng },
      }),
      zone: "",
      created,
      rev: 1,
      mode: input.mode,
      method: input.method,
      ...(device ? { kioskDeviceId: device } : {}),
      paid: false,
      paidAmount: 0,
      formal: false,
      restricted,
      quoteUntil: orderDeadline(created, expiryMinutes),
      fee,
      total:
        fee +
        groups
          .flatMap((ticket) => ticket.lines)
          .reduce((sum, line) => sum + line.price * line.qty, 0),
      tickets: groups,
      hold: "",
      dispatch: "waiting",
      audit: [],
    };
    insist(!kiosk || kiosk.total === order.total, "جمع سفارش تغییر کرده است؛ منو را دوباره بارگیری کنید");
    log(order, user, input.method === "cashier" ? "در انتظار تسویه در کانتر تحویل" : kiosk ? "درخواست بررسی از کیوسک" : "درخواست بررسی");
    if (paymentMethod === "gateway" && isDemo()) {
      order.paid = true;
      order.paidAmount = order.total;
      order.payRef = "DEMO-" + randomUUID();
      log(order, { id: "demo-gateway", role: "finance", name: "شبیه‌ساز درگاه" }, "تأیید خودکار پرداخت آزمایشی", order.payRef);
    }
    // Namespace the lock and serialize issuance for this phone across checkouts.
    await client.query("SELECT pg_advisory_xact_lock(5124072, hashtext($1))", [phone]);
    const assigned = await client.query<{ code: string }>(
      "SELECT data->>'trackingCode' AS code FROM orders WHERE phone=$1 AND data->>'trackingCode' IS NOT NULL",
      [phone],
    );
    const trackingCode = chooseTrackingCode(assigned.rows.map(({ code }) => code), randomInt);
    insist(trackingCode, "ظرفیت کد پیگیری این حساب تکمیل شده است؛ با پشتیبانی تماس بگیرید");
    order.trackingCode = trackingCode;
    await client.query("INSERT INTO orders VALUES($1,$2,$3,$4,$5,1,$6)", [
      order.id,
      order.code,
      hash(order.token),
      phone,
      key,
      order,
    ]);
    await event(client, "order", order.id, 1, order);
    return checkoutReceipt(order);
  });
}
export const historyPageSize = 15;
export async function operationsReceipts(user: Actor, history?: { date: string | null; page: number }) {
  insist(!central() && operationsRoles.includes(user.role), "دسترسی به فاکتورهای عملیات مجاز نیست");
  const date = history?.date ?? null;
  const from = history ? (history.page - 1) * historyPageSize : 0;
  const size = history ? historyPageSize : 150;
  const created = "(data->>'created')::timestamptz";
  const direction = "DESC";
  const scope = !history || date
    ? `WHERE (${created} AT TIME ZONE $3)::date = ${history ? "$4::date" : "(CURRENT_TIMESTAMP AT TIME ZONE $3)::date"}`
    : "";
  const rows = (await db.query<{ data: Order }>(
    `SELECT data FROM orders ${scope} ORDER BY ${created} ${direction}, id ${direction} LIMIT $1 OFFSET $2`,
    [size + 1, from, ...(!history || date ? [orderTimeZone] : []), ...(date ? [date] : [])],
  )).rows;
  return { orders: rows.slice(0, size).map(({ data }) => ({
    ...view(data, user),
    ...(history && { statusReason: receiptStatusReason(data), staffRating: user.role === "manager" ? data.staffRating : undefined }),
  })), more: rows.length > size };
}
export async function list(user: Actor, trackingCode?: unknown): Promise<ReturnType<typeof view>[]> {
  const scope = orderScope(user.role);
  if (!scope) throw Error("دسترسی به سفارش‌های این نقش مجاز نیست");
  if (trackingCode !== undefined) {
    insist(user.role === "customer" && user.phone && isTrackingCode(trackingCode), "کد پیگیری معتبر نیست");
    if (central()) return remoteCustomer(user, "orders", { trackingCode });
    const result = await db.query(
      "SELECT data FROM orders WHERE phone=$1 AND data->>'trackingCode' IS NOT NULL AND data->>'trackingCode'=$2",
      [user.phone, trackingCode],
    );
    return result.rows.map((row) => view(row.data, user));
  }
  if (operationsRoles.includes(user.role)) return (await operationsReceipts(user)).orders;
  if (central()) return remoteCustomer(user, "orders", {});
  const filter =
    scope === "stall"
      ? "WHERE data->'tickets' @> $1::jsonb"
      : scope === "customer"
        ? "WHERE phone=$1"
        : scope === "courier"
          ? "WHERE data->>'driver'=$1"
          : "";
  const params = !filter
    ? []
    : [
        scope === "stall"
          ? JSON.stringify([{ stall: user.stall }])
          : scope === "customer"
            ? user.phone
            : user.id,
      ];
  return (
    await db.query(
      "SELECT data FROM orders " +
        filter +
        " ORDER BY data->>'created' DESC LIMIT 150",
      params,
    )
  ).rows.map((row) => view(row.data, user));
}
export async function change(
  user: Actor,
  input: Command & { id: string; rev: number },
): Promise<{ ok: boolean; rev?: number; rating?: Order["staffRating"] }> {
  if (central()) return remoteCustomer(user, "command", input);
  return tx(async (client) => {
    const order = (
      await client.query("SELECT data FROM orders WHERE id=$1 FOR UPDATE", [
        input.id,
      ])
    ).rows[0]?.data as Order;
    insist(
      order && order.rev === input.rev,
      "فاکتور تغییر کرده؛ دوباره بارگیری کنید",
    );
    const previousStarts = new Map(order.tickets.map(t => [t.stall, t.started]));
    if (input.action === "rate-receipt") {
      insist(user.role === "manager" && validReceiptRating(input.score), "امتیاز فاکتور باید بین ۱ تا ۵ و توسط مدیر ثبت شود");
      const at = new Date().toISOString();
      order.staffRating = { score: input.score, by: user.id, name: user.name, at };
      log(order, user, "ارزیابی داخلی فاکتور", String(input.score), at);
      order.rev++;
    } else if (["incident", "service-fault"].includes(input.action)) {
      insist(
        canDecide(user) &&
          ["returned", "unclaimed"].includes(order.dispatch) &&
          input.note &&
          input.note.trim().length >= 3,
        "علت عدم تحویل و دسترسی مسئول لازم است",
      );
      insist(
        !order.audit.some((item) =>
          ["incident", "service-fault"].includes(item.action),
        ),
        "علت این رخداد قبلاً ثبت شده",
      );
      if (input.action === "incident")
        await put(client, "restriction", order.phone, {
          active: true,
          order: order.code,
          reason: input.note,
          by: user.name,
        });
      log(order, user, input.action, input.note);
      order.rev++;
    } else if (input.action === "replace") {
      insist(
        canDecide(user) &&
          order.hold &&
          input.consent &&
          input.note &&
          input.lines,
        "رضایت مستند مشتری لازم است",
      );
      const next = await tickets(client, input.lines, order.mode);
      for (const old of order.tickets) {
        const updated = next.find((item) => item.stall === old.stall);
        if (
          updated &&
          updated.lines.length === old.lines.length &&
          updated.lines.every((line) =>
            old.lines.some(
              (previous) =>
                previous.id === line.id &&
                previous.qty === line.qty &&
                previous.price === line.price &&
                previous.title === line.title,
            ),
          ) &&
          old.state !== "rejected"
        )
          Object.assign(updated, old);
        else {
          insist(!old.started, "فاکتور شروع‌شده قابل بازنویسی نیست");
          if (updated) updated.version = old.version + 1;
        }
      }
      const total =
        order.fee +
        next
          .flatMap((item) => item.lines)
          .reduce((sum, line) => sum + line.qty * line.price, 0);
      insist(
        !order.paid || total <= order.paidAmount,
        "افزایش مبلغ پس از پرداخت نیازمند رسیدگی مالی است",
      );
      order.total = total;
      if (order.paidAmount > total)
        order.refund = { amount: order.paidAmount - total, state: "pending" };
      order.tickets = next;
      order.formal = false;
      order.hold = "";
      const expiryMinutes = await readOrderExpiry(client);
      order.quoteUntil = orderDeadline(new Date().toISOString(), expiryMinutes);
      order.dispatch = "waiting";
      order.driver = undefined;
      order.rev++;
      log(order, user, "اصلاح با رضایت مشتری", input.note);
      advance(order, new Date().toISOString());
    } else if (input.action === "demo-pay") {
      insist(
        isDemo() &&
          user.role === "customer" &&
          order.phone === user.phone &&
          order.method === "gateway" &&
          !order.paid &&
          !order.hold &&
          order.dispatch === "waiting" &&
          order.tickets.every((ticket) => ticket.state === "accepted") &&
          quoteIsOpen(order.quoteUntil),
        "پرداخت مجاز نیست",
      );
      order.paid = true;
      order.paidAmount = order.total;
      order.payRef = "DEMO-" + randomUUID();
      advance(order, new Date().toISOString());
      order.rev++;
      log(order, user, "پرداخت آزمایشی");
    } else {
      if (input.action === "assign")
        insist(
          (
            await client.query(
              "SELECT 1 FROM accounts WHERE id=$1 AND data->>'role'='courier'",
              [input.driver],
            )
          ).rowCount,
          "پیک را انتخاب کنید",
        );
      if (input.action === "accept") {
        const targetStall = user.role === "stall" ? user.stall : canDecide(user) ? input.stall : undefined;
        const ticket = order.tickets.find((item) => item.stall === targetStall);
        const missing = ticket?.lines.filter((line) => prepMinutes(line.minutes) === undefined) ?? [];
        if (missing.length) {
          const { rows } = await client.query<{ data: Dish }>("SELECT data FROM dishes WHERE id=ANY($1::text[])", [missing.map((line) => line.id)]);
          const catalog = new Map(rows.map(({ data }) => [data.id, data]));
          for (const line of missing) {
            const dish = catalog.get(line.id);
            if (dish && dish.stall === line.stall) line.minutes = prepMinutes(dish.minutes);
          }
        }
      }
      const expiryMinutes = input.action === "resolve" ? await readOrderExpiry(client) : undefined;
      transition(order, user, input, new Date().toISOString(), expiryMinutes);
      if (input.action === "receive")
        await client.query("INSERT INTO payment_refs VALUES($1,$2,$3)", [
          order.method,
          order.payRef,
          order.id,
        ]);
    }
    await queueNewKitchenPrints(client, order, previousStarts);
    await client.query("UPDATE orders SET data=$1,rev=$2 WHERE id=$3", [
      order,
      order.rev,
      order.id,
    ]);
    await event(client, "order", order.id, order.rev, order);
    return input.action === "rate-receipt" ? { ok: true, rev: order.rev, rating: order.staffRating } : { ok: true };
  });
}
