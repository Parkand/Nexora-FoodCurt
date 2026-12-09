"use client";

import { useCallback, useEffect, useState } from "react";
import type { BoardProps, DisplayOrder } from "../orders/OrderBoard";
import { number, post } from "../shared/client";

type Props = Pick<BoardProps, "code" | "initial" | "demo"> & { gateway: boolean };
const closed = new Set(["delivered", "cancelled", "returned", "unclaimed"]);
const icons = [
  "M12 8v4l2 2m7-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  "M3 17h18M5 17a7 7 0 0 1 14 0M12 10V8m-1 0h2M4 20h16",
  "M3 6h11v11H3zm11 4h4l3 4v3h-7m-7 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm11 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
];

function progress(order: DisplayOrder) {
  if (order.dispatch === "delivered") return 3;
  if (order.mode === "pickup" && order.dispatch === "queued") return 2;
  if (order.mode !== "pickup" && ["route", "returned"].includes(order.dispatch)) return 2;
  if (["queued", "assigned", "unclaimed"].includes(order.dispatch) ||
      order.tickets.some((ticket) => ["cooking", "ready"].includes(ticket.state)) ||
      (order.formal && !order.hold && (order.method !== "transfer" || order.paid))) return 1;
  return 0;
}

function TrackingCard({ order, demo, gateway, refresh }: Omit<Props, "code" | "initial"> & {
  order: DisplayOrder;
  refresh: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pickup = order.mode === "pickup";
  const phase = progress(order);
  const paused = ["cancelled", "returned", "unclaimed"].includes(order.dispatch);
  const labels = ["در حال تأیید", "در حال آماده‌سازی", pickup ? "آمادهٔ دریافت" : "در حال ارسال"];
  const message = ({ cancelled: "سفارش لغو شد", returned: "سفارش برگشت خورد", unclaimed: "سفارش تحویل داده نشد", delivered: "سفارش تحویل شد" } as Record<string, string>)[order.dispatch]
    || (order.hold ? "پیگیری سفارش در دست بررسی است" : "");
  const canPay = (demo || gateway) && order.method === "gateway" && !order.paid && !order.hold &&
    order.dispatch === "waiting" && order.tickets.length > 0 &&
    order.tickets.every((ticket) => ticket.state === "accepted") &&
    !!order.quoteUntil && Date.parse(order.quoteUntil) > Date.now();

  async function run(action: "pay" | "cancel") {
    if (busy) return;
    setBusy(true);
    setError("");
    const body = { id: order.id, rev: order.rev };
    try {
      if (action === "pay" && !demo) {
        const result = await post<{ url: string }>("gateway", body);
        window.location.assign(result.url);
        return;
      }
      await post("command", { ...body, action: action === "pay" ? "demo-pay" : "cancel-request" });
      await refresh();
    } catch {
      setError(action === "pay" ? "پرداخت انجام نشد. وضعیت سفارش را دوباره بررسی کنید." : "درخواست لغو ثبت نشد. دوباره تلاش کنید.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className="panel customer-track-card" dir="rtl">
      <div className="customer-track-heading">
        <h2>سفارش <bdi dir="ltr">{order.code}</bdi></h2>
        {order.total !== undefined && <strong>{number(order.total)} تومان</strong>}
      </div>
      <ol className="customer-track-steps" aria-label="مراحل سفارش">
        {labels.map((label, index) => {
          const state = index < phase ? "done" : index === phase && !paused ? "current" : "future";
          return (
            <li key={label} data-step={state} aria-current={state === "current" ? "step" : undefined}>
              <span className="customer-track-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
                  <path d={state === "done" ? "m5 12 4 4L19 6" : icons[index]} />
                </svg>
              </span>
              <span>{label}</span>
              {state === "done" && <span className="customer-track-sr"> (انجام شد)</span>}
              {state === "future" && <span className="customer-track-sr"> (هنوز شروع نشده)</span>}
              {index < 2 && <span className="customer-track-arrow" aria-hidden="true">←</span>}
            </li>
          );
        })}
      </ol>
      {message && <p className="customer-track-message">{message}</p>}
      <div className="customer-track-actions">
        <details>
          <summary>جزئیات سفارش</summary>
          <ul>
            {order.tickets.flatMap((ticket) => ticket.lines.map((line) => (
              <li key={`${ticket.stall}:${line.id}`}>{line.title} × {number(line.qty)}</li>
            )))}
          </ul>
          {!pickup && order.address && <p>نشانی: {order.address}</p>}
          {order.method === "terminal" && !order.paid && <p>پرداخت هنگام تحویل</p>}
          {order.method === "transfer" && <p>روش پرداخت: کارت‌به‌کارت</p>}
          {!closed.has(order.dispatch) && !order.hold && (
            <button type="button" className="action" disabled={busy} onClick={() => void run("cancel")}>درخواست لغو</button>
          )}
        </details>
        {canPay && <button type="button" className="btn" disabled={busy} onClick={() => void run("pay")}>{demo ? "پرداخت آزمایشی" : "پرداخت آنلاین"}</button>}
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}

export default function TrackingForm({ code, initial, demo, gateway }: Props) {
  const [orders, setOrders] = useState(initial);
  const [filter, setFilter] = useState(code || "");
  const [offline, setOffline] = useState(false);
  const refresh = useCallback(async () => {
    try {
      setOrders(await post<DisplayOrder[]>("orders", {}));
      setOffline(false);
    } catch {
      setOffline(true);
    }
  }, []);
  useEffect(() => {
    const timer = setInterval(() => void refresh(), 6000);
    return () => clearInterval(timer);
  }, [refresh]);
  const visible = orders.filter((order) => order.code.toUpperCase().includes(filter.trim().toUpperCase()));
  return (
    <div className="stack customer-track">
      <input type="search" aria-label="جستجوی شماره سفارش" placeholder="جستجوی شماره سفارش" value={filter} onChange={(event) => setFilter(event.target.value)} />
      {offline && <p role="status">فعلاً وضعیت سفارش به‌روزرسانی نشد.</p>}
      {visible.map((order) => <TrackingCard key={order.id} order={order} demo={demo} gateway={gateway} refresh={refresh} />)}
      {!visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}
    </div>
  );
}
