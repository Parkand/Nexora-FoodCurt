"use client";
import StallPicker, { bySlot } from "@/components/stalls/StallPicker";
import { useEffect, useState } from "react";
import { post, msg } from "../shared/client";
import type { BoardProps, DisplayOrder } from "./OrderBoard";
import { canDecide } from "@/domain/rules";
import { quoteIsOpen, ticketPreparation } from "@/domain/order-policy";
import TicketPreparation from "./TicketPreparation";

import { getActionVisual } from "./orderActionVisuals";

export function getOrderActions({ order, user, demo }: Pick<BoardProps, "user" | "demo"> & { order: DisplayOrder }) {
  const ops = ["manager", "operations"].includes(user.role),
    decision = canDecide(user),
    actions: Record<string, string> = {};
  if (
    !["delivered", "cancelled", "returned", "unclaimed"].includes(
      order.dispatch,
    )
  ) {
    if (user.role === "stall" || decision) {
      if (!order.hold && order.tickets.some((t) => t.state === "review"))
        actions.accept = "تأیید موجودی";
      if (
        user.role !== "stall" &&
        order.formal &&
        !order.hold &&
        order.dispatch === "waiting" &&
        !order.noDispatch &&
        (!(order.method === "transfer" || order.method === "gateway" || order.restricted) || order.paid) &&
        order.tickets.every((t) => ["accepted", "cooking", "ready"].includes(t.state)) &&
        order.tickets.some((t) => t.state === "accepted")
      )
        actions.start = "شروع پخت";
      if (order.tickets.some((t) => t.state === "cooking"))
        actions.ready = "بسته‌بندی شد";
      actions.reject = "گزارش مشکل";
      actions.delay = "اعلام تأخیر";
    }
    if ((ops || user.role === "customer") && !order.hold)
      actions["cancel-request"] = "درخواست لغو";
    if (decision && order.hold) {
      actions.resolve = "رفع توقف";
      actions.replace = "اصلاح اقلام";
      if (order.tickets.some((t) => t.started) && order.dispatch !== "route")
        actions["no-dispatch"] = "عدم اعزام پس از انصراف";
      if (!order.tickets.some((t) => t.started))
        actions.cancel = "لغو با تصمیم مسئول";
    }
    if (
      !order.paid &&
      order.method !== "gateway" &&
      (order.method !== "cashier" || (order.mode === "pickup" && !order.hold && order.dispatch === "queued" && order.tickets.length > 0 && order.tickets.every(t => t.state === "ready"))) &&
      (ops ||
        user.role === "finance" ||
        (user.role === "courier" && order.method === "terminal"))
    )
      actions.receive = order.method === "cashier" ? "ثبت تسویه در کانتر" : "ثبت وصول";
    if (
      user.role === "customer" &&
      order.method === "gateway" &&
      !order.paid &&
      quoteIsOpen(order.quoteUntil) &&
      order.tickets.every((t) => t.state === "accepted")
    ) {
      if (demo) actions["demo-pay"] = "پرداخت آزمایشی";
      else actions.gateway = "ورود به درگاه";
    }
    if (ops && order.mode === "delivery" && order.dispatch === "queued")
      actions.assign = "تخصیص پیک";
    if (user.role === "courier" && order.dispatch === "assigned")
      actions.collect = "دریافت بسته";
    if (user.role === "courier" && order.dispatch === "route") {
      actions.contact = "ثبت تماس";
      actions.return = "بازگشت سفارش";
    }
    if (
      order.paid &&
      (order.mode === "pickup"
        ? ops && order.dispatch === "queued"
        : user.role === "courier" && order.dispatch === "route")
    )
      actions.deliver = "تحویل به مشتری";
  }
  if (
    ["manager", "finance"].includes(user.role) &&
    order.refund?.state === "pending"
  )
    actions.refund = "ثبت بازپرداخت";
  if (decision && ["returned", "unclaimed"].includes(order.dispatch)) {
    actions.incident = "ثبت علت منتسب به مشتری";
    actions["service-fault"] = "ثبت خطای سرویس";
  }
  return actions;
}

export function orderActionLabel(action: string, label: string, order: DisplayOrder) {
  return action === "receive" && order.method === "transfer" ? "تأیید وصول کارت‌به‌کارت" : label;
}

export default function OrderControls({
  order, user, stalls, drivers, dishes, demo, kitchenCards, onDone, presetAction,
}: BoardProps & { order: DisplayOrder; onDone: () => Promise<void>; presetAction?: string }) {
  const [selected, choose] = useState(presetAction ?? ""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const deadline = order.quoteUntil;
  const [pickedStall, pickStall] = useState("");
  const stalledActions = selected === "accept" ? order.tickets.filter((ticket) => ticket.state === "review") : order.tickets;
  const stallOptions = stalls.filter((item) => stalledActions.some((ticket) => ticket.stall === item.id)).sort(bySlot);
  const selectedStall = stallOptions.some((stall) => stall.id === pickedStall) ? pickedStall : stallOptions[0]?.id ?? "";
  const acceptedTicket = order.tickets.find((ticket) => ticket.stall === (user.role === "stall" ? user.stall : selectedStall));
  const preparation = selected === "accept" && acceptedTicket ? ticketPreparation(acceptedTicket.lines, new Map(dishes.map((dish) => [dish.id, dish]))) : undefined;
  const [expiredDeadline, setExpiredDeadline] = useState<string>();
  useEffect(() => {
    if (!deadline) return;
    const remaining = Date.parse(deadline) - Date.now();
    if (!Number.isFinite(remaining)) return;
    const timer = window.setTimeout(() => {
      setExpiredDeadline(deadline);
      choose((current) => current === "accept" ? "" : current);
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  const expiryMessage = "مهلت تأیید موجودی این فاکتور گذشته است.";
  const actions = getOrderActions({ order, user, demo });
  const iconActions = ["manager", "operations"].includes(user.role) || (user.role === "stall" && kitchenCards === true);
  const acceptExpired = !!actions.accept && (!quoteIsOpen(deadline) || (!!deadline && expiredDeadline === deadline));
  const action = actions[selected] && !(acceptExpired && selected === "accept") ? selected : "";
  // A refresh can invalidate an action between opening the dialog and submitting.
  if (presetAction && selected && !action) return <p role="status">این اقدام دیگر برای این فاکتور در دسترس نیست.</p>;
  if (!Object.keys(actions).length || (presetAction && !selected)) return null;
  return (
    <form
      className="form"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!action || busy) return;
        if (action === "accept" && deadline && !quoteIsOpen(deadline)) {
          setExpiredDeadline(deadline);
          choose("");
          return;
        }
        const form = new FormData(event.currentTarget),
          values = Object.fromEntries(form);
        setBusy(true);
        setError("");
        try {
          if (action === "gateway") {
            const result = await post<{ url: string }>("gateway", {
              id: order.id,
              rev: order.rev,
            });
            window.location.assign(result.url);
            return;
          }
          await post("command", {
            ...values,
            action,
            id: order.id,
            rev: order.rev,
            minutes: values.minutes === undefined ? undefined : Number(values.minutes),
            amount: Number(values.amount),
            consent: form.has("consent"),
            lines:
              action === "replace"
                ? dishes
                    .map((dish) => ({
                      id: dish.id,
                      qty: Number(form.get("qty-" + dish.id) || 0),
                    }))
                    .filter((line) => line.qty > 0)
                : undefined,
          });
          choose("");
          await onDone();
        } catch (e) {
          setError(msg(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {acceptExpired && error !== expiryMessage && (
        <p role="status" className="alert">{expiryMessage}</p>
      )}
      {presetAction ? <strong>{orderActionLabel(presetAction, actions[presetAction], order)}</strong> : iconActions ? (
        <fieldset className="order-action-picker" disabled={busy}>
          <legend>انتخاب اقدام</legend>
          <div className="order-action-grid">
            {Object.entries(actions).map(([key, title]) => {
              const { icon: Icon, tone } = getActionVisual(key);
              return <button
                className="order-action-card"
                data-status-tone={tone}
                type="button"
                key={key}
                aria-pressed={action === key}
                disabled={key === "accept" && acceptExpired}
                onClick={() => {
                  choose(action === key ? "" : key);
                  setError("");
                }}
              >
                <Icon className="order-action-glyph" size={19} aria-hidden="true" />
                {orderActionLabel(key, title, order)}
              </button>;
            })}
          </div>
        </fieldset>
      ) : (
        <label>
          اقدام
          <select
            value={action}
            onChange={(e) => {
              choose(e.target.value);
              setError("");
            }}
          >
            <option value="">انتخاب اقدام…</option>
            {Object.entries(actions).map(([key, title]) => (
              <option key={key} value={key} disabled={key === "accept" && acceptExpired}>
                {title}
              </option>
            ))}
          </select>
        </label>
      )}
      {action && (
        <>
          {user.role !== "stall" &&
            ["accept", "reject", "start", "delay", "ready"].includes(
              action,
            ) && (
              <StallPicker options={stallOptions} value={selectedStall} onPick={pickStall} name="stall" label="فاکتور غرفه"/>
            )}
          {action === "accept" && preparation && acceptedTicket && <TicketPreparation lines={acceptedTicket.lines} preparation={preparation} />}
          {(action === "delay" || (action === "accept" && !preparation)) && (
            <label>
              دقیقه تا بسته‌بندی
              <input name="minutes" type="number" min="1" max="1440" required />
            </label>
          )}
          {[
            "reject",
            "cancel",
            "resolve",
            "return",
            "contact",
            "replace",
            "no-dispatch",
            "incident",
            "service-fault",
          ].includes(action) ||
          (action === "start" && user.role !== "stall") ? (
            <label>
              دلیل، نام تأییدکننده یا شرح پیگیری
              <textarea name="note" required minLength={3} />
            </label>
          ) : null}
          {action === "replace" && (
            <fieldset>
              <legend>اقلام نهایی پس از توافق</legend>
              {dishes.map((d) => (
                <label key={d.id}>
                  {d.title}
                  <input
                    type="number"
                    min="0"
                    max="99"
                    name={"qty-" + d.id}
                    defaultValue={
                      order.tickets
                        .flatMap((t) => t.lines)
                        .find((l) => l.id === d.id)?.qty || 0
                    }
                  />
                </label>
              ))}
              <label>
                <span>
                  <input type="checkbox" required name="consent" /> مشتری مبلغ،
                  اقلام و موعد جدید را پذیرفت.
                </span>
              </label>
            </fieldset>
          )}
          {action === "receive" && order.method === "cashier" && <label>
            نوع تسویه در کانتر
            <select name="counterTender" required defaultValue="">
              <option value="" disabled>انتخاب نوع تسویه</option>
              <option value="cash">نقدی</option>
              <option value="card">کارت‌خوان کانتر</option>
            </select>
          </label>}
          {["receive", "refund"].includes(action) && (
            <label>
              {action === "receive" && order.method === "cashier" ? "شماره رسید نقدی یا مرجع تراکنش کارت‌خوان" : "مرجع واقعی تراکنش"}
              <input name="reference" required minLength={4} maxLength={120} />
            </label>
          )}
          {action === "receive" && (
            <label>
              مبلغ وصول‌شده (تومان)
              <input type="number" name="amount" min="0" step="1" required
                defaultValue={order.method === "transfer" || order.method === "cashier" ? order.total : undefined} />
            </label>
          )}
          {action === "assign" && (
            <label>
              پیک
              <select name="driver">
                {drivers.map((driver) => (
                  <option value={driver.id} key={driver.id}>
                    {driver.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button className="btn" disabled={busy}>
            {actions[action]}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
