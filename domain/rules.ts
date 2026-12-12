import type { Order, Ticket, Actor, Command, Stall } from "./types";
import { orderDeadline, quoteIsOpen, ticketPreparation } from "./order-policy";
export function insist(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Error(msg);
}
export const norm = (s: string) =>
  s
    .trim()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s\u200c]+/g, " ");
export const digits = (s: string) =>
  s
    .replace(/[۰-۹]/g, (x) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(x)))
    .replace(/[٠-٩]/g, (x) => String("٠١٢٣٤٥٦٧٨٩".indexOf(x)));
export function mobile(s: string) {
  const phone = digits(s)
    .replace(/[\s-]/g, "")
    .replace(/^(\+98|0098)/, "0");
  insist(/^09\d{9}$/.test(phone), "شماره موبایل معتبر نیست");
  return phone;
}
export function membership(s: Stall, mode: string, at: string) {
  return !s.archivedAt && s.active !== false && s.members.some(
    (m) =>
      m.start <= at &&
      (!m.end || at < m.end) &&
      m.call &&
      (mode !== "delivery" || m.delivery),
  );
}
export const canDecide = (a: Actor) =>
  a.role === "manager" || (a.role === "operations" && a.decide === true);
export const log = (
  o: Order,
  a: Actor,
  action: string,
  note = "",
  at = new Date().toISOString(),
) => o.audit.push({ at, by: a.name, action, note });
export function advance(o: Order, now: string) {
  if (
    o.hold ||
    ["cancelled", "returned", "delivered", "unclaimed"].includes(o.dispatch)
  )
    return;
  if (
    o.tickets.every((t) => !["review", "rejected"].includes(t.state)) &&
    (!(o.method === "gateway" || o.restricted) || o.paid)
  ) {
    if (!o.formal && !quoteIsOpen(o.quoteUntil, Date.parse(now))) return;
    o.formal = true;
    o.due = o.tickets
      .map((t) => t.promise || now)
      .sort()
      .at(-1);
    if (canStartCooking(o) && o.tickets.some((t) => t.state === "accepted")) {
      for (const ticket of o.tickets) {
        if (ticket.state !== "accepted") continue;
        ticket.state = "cooking";
        ticket.started = now;
      }
      o.audit.push({ at: now, by: "سامانه", action: "شروع خودکار پخت", note: "تأیید غرفه‌ها کامل و مانع پرداخت یا عملیات وجود ندارد" });
    }
    if (
      o.tickets.every((t) => t.state === "ready") &&
      o.dispatch === "waiting"
    ) {
      o.dispatch = o.noDispatch ? "unclaimed" : "queued";
      o.audit.push({
        at: now,
        by: "سامانه",
        action: "آماده دریافت",
        note: "همه بسته‌ها آماده‌اند",
      });
    }
  }
}
export function canStartCooking(o: Order) {
  return o.formal && !o.hold && o.dispatch === "waiting" && !o.noDispatch &&
    o.tickets.length > 0 &&
    o.tickets.every((t) => ["accepted", "cooking", "ready"].includes(t.state)) &&
    (!(o.method === "transfer" || o.method === "gateway" || o.restricted) || o.paid);
}
export function transition(
  o: Order,
  a: Actor,
  c: Command,
  now = new Date().toISOString(),
  expiryMinutes?: number,
) {
  const ops = ["operations", "manager"].includes(a.role),
    decision = canDecide(a),
    ticket = o.tickets.find(
      (t) => t.stall === (a.role === "stall" ? a.stall : c.stall),
    );
  const target = (): Ticket => {
    insist(ticket && (a.role === "stall" || decision), "دسترسی به فاکتور ندارید");
    if (a.role === "stall" && c.stall)
      insist(c.stall === a.stall, "دسترسی به غرفه دیگر ندارید");
    return ticket;
  };
  insist(
    !["delivered", "cancelled", "returned", "unclaimed"].includes(o.dispatch) ||
      c.action === "refund",
    "این سفارش بسته شده است",
  );
  const note = String(c.note || "")
    .trim()
    .slice(0, 800);
  const reason = () =>
    insist(note.length >= 3, "علت یا نام تأییدکننده را ثبت کنید");
  const eta = (minutes = c.minutes) => {
    insist(
      minutes !== undefined && Number.isInteger(minutes) && minutes > 0 && minutes <= 1440,
      "دقیقه معتبر وارد کنید",
    );
    return new Date(Date.parse(now) + minutes * 60000).toISOString();
  };
  switch (c.action) {
    case "accept": {
      const t = target();
      insist(!o.hold, "تأیید موجودی ممکن نیست؛ سفارش متوقف شده است.");
      insist(t.state === "review", "این فاکتور دیگر در وضعیت منتظر بررسی نیست.");
      insist(quoteIsOpen(o.quoteUntil, Date.parse(now)), "مهلت تأیید موجودی این فاکتور گذشته است.");
      t.promise = eta(ticketPreparation(t.lines).total);
      t.state = "accepted";
      break;
    }
    case "reject": {
      const t = target();
      reason();
      insist(t.state !== "ready", "فاکتور بسته‌بندی شده است");
      if (t.state !== "cooking") t.state = "rejected";
      o.hold = note;
      break;
    }
    case "start": {
      const t = target();
      insist(
        canStartCooking(o) && t.state === "accepted",
        "اجازه شروع پخت صادر نشده",
      );
      if (a.role !== "stall") reason();
      t.state = "cooking";
      t.started = now;
      break;
    }
    case "ready": {
      const t = target();
      insist(t.state === "cooking", "ابتدا شروع پخت را ثبت کنید");
      t.state = "ready";
      t.readyAt = now;
      break;
    }
    case "delay": {
      const t = target();
      insist(
        ["accepted", "cooking"].includes(t.state),
        "فاکتور در حال آماده‌سازی نیست",
      );
      t.promise = eta();
      break;
    }
    case "cancel-request":
      insist(
        ops || (a.role === "customer" && a.phone === o.phone),
        "دسترسی ندارید",
      );
      o.hold = "درخواست انصراف مشتری";
      break;
    case "resolve":
      insist(decision && o.hold, "نیاز به مجوز تصمیم یا هشدار باز است");
      reason();
      for (const t of o.tickets)
        if (t.state === "rejected") {
          t.state = "review";
          t.version++;
        }
      o.formal =
        o.formal && o.tickets.every((ticket) => ticket.state !== "review");
      o.hold = "";
      o.quoteUntil = orderDeadline(now, expiryMinutes);
      break;
    case "no-dispatch":
      insist(
        decision &&
          o.hold &&
          o.tickets.some((ticket) => ticket.started) &&
          !["route", "delivered"].includes(o.dispatch),
        "عدم اعزام مجاز نیست",
      );
      reason();
      o.noDispatch = true;
      o.statusReason = note;
      o.dispatch = "waiting";
      o.hold = "";
      break;
    case "cancel":
      insist(
        decision && o.hold && !o.tickets.some((t) => t.started),
        "لغو خودکار پس از شروع پخت مجاز نیست",
      );
      reason();
      o.dispatch = "cancelled";
      o.statusReason = note;
      if (o.paid) o.refund = { amount: o.paidAmount, state: "pending" };
      break;
    case "receive":
      insist(
        (ops ||
          a.role === "finance" ||
          (a.role === "courier" &&
            o.driver === a.id &&
            o.method === "terminal" &&
            o.dispatch === "route")) &&
          o.method !== "gateway" &&
          (o.method !== "cashier" || (o.mode === "pickup" && !o.hold && o.dispatch === "queued" && o.tickets.length > 0 && o.tickets.every(t => t.state === "ready"))) &&
          !o.paid,
        "ثبت وصول مجاز نیست",
      );
      insist(
        c.amount === o.total,
        "مبلغ وصول با جمع فاکتور برابر نیست؛ تسویه ثبت نشد",
      );
      insist(
        String(c.reference || "").trim().length >= 4 && String(c.reference).trim().length <= 120,
        "مرجع وصول معتبر وارد کنید",
      );
      if (o.method === "cashier") {
        insist(c.counterTender === "cash" || c.counterTender === "card", "نوع تسویه در کانتر را مشخص کنید");
        o.counterTender = c.counterTender;
      }
      o.paid = true;
      o.paidAmount = o.total;
      o.payRef = String(c.reference).trim();
      break;
    case "assign":
      insist(
        ops &&
          o.mode === "delivery" &&
          !o.hold &&
          o.dispatch === "queued" &&
          c.driver,
        "تخصیص مجاز نیست",
      );
      o.driver = c.driver;
      o.dispatch = "assigned";
      break;
    case "collect":
      insist(
        a.role === "courier" &&
          o.driver === a.id &&
          o.dispatch === "assigned" &&
          !o.hold,
        "دریافت بسته مجاز نیست",
      );
      o.dispatch = "route";
      break;
    case "deliver":
      insist(
        !o.hold &&
          o.paid &&
          (o.mode === "pickup"
            ? ops && o.dispatch === "queued"
            : a.role === "courier" &&
              o.driver === a.id &&
              o.dispatch === "route"),
        "پرداخت، آمادگی یا دسترسی تحویل تأیید نشده",
      );
      o.dispatch = "delivered";
      break;
    case "contact":
      insist(a.role === "courier" && o.driver === a.id, "دسترسی ندارید");
      reason();
      break;
    case "return":
      insist(
        a.role === "courier" && o.driver === a.id && o.dispatch === "route",
        "مرجوعی مجاز نیست",
      );
      reason();
      o.dispatch = "returned";
      o.statusReason = note;
      break;
    case "refund":
      insist(
        (a.role === "finance" || a.role === "manager") &&
          o.refund?.state === "pending" &&
          c.reference,
        "مرجع بازپرداخت الزامی است",
      );
      o.refund.state = "done";
      o.refund.ref = c.reference;
      break;
    default:
      throw Error("اقدام ناشناخته");
  }
  log(o, a, c.action, [note, c.reference].filter(Boolean).join(" · "), now);
  advance(o, now);
  o.rev++;
  return o;
}
