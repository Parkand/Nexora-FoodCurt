"use client";

import { useCallback, useEffect, useState } from "react";
import type { BoardProps, DisplayOrder } from "../orders/OrderBoard";
import { number, post } from "../shared/client";
import { isTrackingCode, normalizeTrackingDigits } from "../../domain/tracking-code";
import { quoteIsOpen } from "../../domain/order-policy";
import styles from "./TrackingLookup.module.css";

type Props = Pick<BoardProps, "code" | "initial" | "demo"> & { gateway: boolean };
type Mode = "short" | "invoice";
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
  const terminal: Partial<Record<DisplayOrder["dispatch"], { text: string; status: "success" | "danger" }>> = {
    delivered: { text: "سفارش تحویل شد", status: "success" },
    cancelled: { text: "سفارش لغو شد", status: "danger" },
    returned: { text: "سفارش برگشت خورد", status: "danger" },
    unclaimed: { text: "سفارش تحویل داده نشد", status: "danger" },
  };
  const message = terminal[order.dispatch] ??
    (order.hold ? { text: "پیگیری سفارش در دست بررسی است", status: "neutral" } : undefined);
  const canPay = (demo || gateway) && order.method === "gateway" && !order.paid && !order.hold &&
    order.dispatch === "waiting" && order.tickets.length > 0 &&
    order.tickets.every((ticket) => ticket.state === "accepted") &&
    quoteIsOpen(order.quoteUntil);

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
        <h2>{order.trackingCode ? <>کد پیگیری <bdi dir="ltr" className={styles.badge}>{order.trackingCode}</bdi></> : <>سفارش <bdi dir="ltr">{order.code}</bdi></>}</h2>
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
      {message && <p className="customer-track-message" data-status={message.status}>{message.text}</p>}
      <div className="customer-track-actions">
        <details>
          <summary>جزئیات سفارش</summary>
          {order.trackingCode && <p>شمارهٔ کامل فاکتور: <bdi dir="ltr">{order.code}</bdi></p>}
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
  const [mode, setMode] = useState<Mode>("short");
  const [orders, setOrders] = useState(initial);
  const [filter, setFilter] = useState(code || "");
  const [invoiceDraft, setInvoiceDraft] = useState(code || "");
  const [trackingCode, setTrackingCode] = useState("");
  const [lookup, setLookup] = useState<{ code: string; orders: DisplayOrder[]; error?: boolean }>();
  const [lookupRetry, setLookupRetry] = useState(0);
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
    if (trackingCode) return;
    const timer = setInterval(() => void refresh(), 6000);
    return () => clearInterval(timer);
  }, [refresh, trackingCode]);
  useEffect(() => {
    if (mode !== "short" || !isTrackingCode(trackingCode)) return;
    let active = true;
    let busy = false;
    async function find() {
      if (busy) return;
      busy = true;
      try {
        const matches = await post<DisplayOrder[]>("orders", { trackingCode });
        if (active) setLookup({ code: trackingCode, orders: matches });
      } catch {
        if (active) setLookup({ code: trackingCode, orders: [], error: true });
      } finally {
        busy = false;
      }
    }
    const start = setTimeout(() => void find(), 250);
    const timer = setInterval(() => void find(), 6000);
    return () => {
      active = false;
      clearTimeout(start);
      clearInterval(timer);
    };
  }, [mode, trackingCode, lookupRetry]);
  const invoiceFilter = normalizeTrackingDigits(filter).trim().toUpperCase();
  const visible = trackingCode
    ? (lookup?.code === trackingCode ? lookup.orders : [])
    : mode === "invoice" && !invoiceFilter
      ? []
      : orders.filter((order) => order.code.toUpperCase().includes(invoiceFilter));
  function switchMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setLookup(undefined);
    setTrackingCode("");
    setFilter("");
  }
  const searchMessage = !trackingCode ? "" : !isTrackingCode(trackingCode) ? "هر چهار رقم را وارد کنید." :
    lookup?.code !== trackingCode ? "در حال جست‌وجو…" : lookup.error ? "جست‌وجو انجام نشد؛ اتصال را بررسی کنید." :
      !visible.length ? "سفارشی با این کد در حساب شما پیدا نشد." : "";
  async function refreshVisible() {
    if (isTrackingCode(trackingCode)) setLookupRetry((value) => value + 1);
    else await refresh();
  }
  return (
    <div className="stack customer-track">
      <section className={`panel ${styles.search}`} aria-labelledby="tracking-lookup-title" dir="rtl">
        <h2 id="tracking-lookup-title">جست‌وجوی سفارش</h2>
        <fieldset className={styles.modes}>
          <legend className="customer-track-sr">نوع جست‌وجو</legend>
          <label className={styles.mode}>
            <input type="radio" name="tracking-mode" value="short" checked={mode === "short"}
              onChange={() => switchMode("short")} />
            <span>کد ۴ رقمی</span>
          </label>
          <label className={styles.mode}>
            <input type="radio" name="tracking-mode" value="invoice" checked={mode === "invoice"}
              onChange={() => switchMode("invoice")} />
            <span>شمارهٔ کامل فاکتور</span>
          </label>
        </fieldset>
        {mode === "short" ? (
          <div className={styles.field}>
            <label htmlFor="short-tracking-code">کد ۴ رقمی پیگیری</label>
            <input id="short-tracking-code" className={styles.short} type="text" inputMode="numeric"
              dir="ltr" autoComplete="off" placeholder="کد روی رسید" value={trackingCode}
              aria-describedby="short-tracking-help"
              onChange={(event) => {
                const next = normalizeTrackingDigits(event.target.value).replace(/[^0-9]/g, "").slice(0, 4);
                if (next !== trackingCode) setLookup(undefined);
                setTrackingCode(next);
                if (next && filter) { setFilter(""); setInvoiceDraft(""); }
              }} />
            <p id="short-tracking-help">کد چهاررقمی روی رسید سفارش‌های جدید است.</p>
          </div>
        ) : (
          <form className={styles.field} aria-label="جست‌وجو با شمارهٔ کامل فاکتور" onSubmit={(event) => {
            event.preventDefault();
            const invoice = normalizeTrackingDigits(invoiceDraft).trim();
            setTrackingCode("");
            setLookup(undefined);
            setFilter(invoice);
          }}>
            <label htmlFor="full-invoice-code">شمارهٔ کامل فاکتور</label>
            <div className={styles.invoiceRow}>
              <input id="full-invoice-code" type="search" dir="ltr" autoComplete="off"
                spellCheck={false} value={invoiceDraft} aria-describedby="full-invoice-help"
                onChange={(event) => setInvoiceDraft(event.target.value)} />
              <button type="submit" className="btn">جست‌وجو</button>
            </div>
            <p id="full-invoice-help">برای سفارش‌های قدیمی هم از شمارهٔ کامل استفاده کنید.</p>
          </form>
        )}
        {searchMessage && <p role="status">{searchMessage}</p>}
        {!trackingCode && filter && <p role="status">{visible.length ? 'نتیجهٔ جست‌وجوی شمارهٔ فاکتور نمایش داده شد.' : 'سفارشی با این شماره در فهرست حساب شما پیدا نشد.'}</p>}
      </section>
      {!trackingCode && offline && <p role="status">فعلاً وضعیت سفارش به‌روزرسانی نشد.</p>}
      {visible.map((order) => <TrackingCard key={order.id} order={order} demo={demo} gateway={gateway} refresh={refreshVisible} />)}
      {mode === "short" && !trackingCode && !filter && !visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}
    </div>
  );
}
