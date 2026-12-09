"use client";
import Notifications from "../workspace/Notifications";
import { useState, useEffect, useCallback, useRef } from "react";
import type { Actor, Order, Ticket, Dish } from "@/domain/types";
import { canDecide } from "@/domain/rules";
import { post, number, msg, labels } from "../shared/client";
import OrderControls from "./OrderControls";
export type DisplayOrder = Partial<Order> &
  Pick<
    Order,
    | "id"
    | "rev"
    | "code"
    | "dispatch"
    | "tickets"
    | "hold"
    | "formal"
    | "created"
  >;
export type BoardProps = {
  user: Actor;
  initial: DisplayOrder[];
  stalls: import("../stalls/StallPicker").StallOption[];
  names: Record<string, string>;
  drivers: Actor[];
  dishes: Dish[];
  demo: boolean;
  code?: string;
  seconds: number;
};
export default function OrderBoard(props: BoardProps) {
  const { user, initial, names } = props;
  const compact = ["manager", "operations"].includes(user.role);
  const [orders, setOrders] = useState(initial),
    [filter, setFilter] = useState(props.code || ""),
    [error, setError] = useState(""),
    [sound, setSound] = useState(false);
  const latest = useRef(orders);
  latest.current = orders;
  const refresh = useCallback(async () => {
    try {
      setOrders(await post<DisplayOrder[]>("orders", {}));
    } catch (error) {
      setError(msg(error));
    }
  }, []);
  useEffect(() => {
    const timer = setInterval(refresh, 6000);
    return () => clearInterval(timer);
  }, [refresh]);
  useEffect(() => {
    if (!sound || user.role !== "stall") return;
    const timer = setInterval(() => {
      if (
        latest.current.some(
          (order) =>
            !order.hold &&
            order.dispatch === "waiting" &&
            order.tickets.some(
              (ticket) =>
                ticket.state === "review" ||
                (order.formal && ticket.state === "accepted"),
            ),
        )
      ) {
        const audio = new AudioContext();
        const oscillator = audio.createOscillator();
        const gain = audio.createGain();
        gain.gain.value = 0.045;
        oscillator.connect(gain);
        gain.connect(audio.destination);
        oscillator.start();
        oscillator.stop(audio.currentTime + 0.18);
        oscillator.onended = () => {
          void audio.close();
        };
      }
    }, props.seconds * 1000);
    return () => clearInterval(timer);
  }, [sound, user.role, props.seconds]);
  return (
    <div className="stack">
      {!["manager","operations"].includes(user.role)&&<Notifications />}
      <div className="spread">
        <input
          type="search"
          placeholder="جستجوی کد پیگیری"
          aria-label="جستجوی کد"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {user.role === "stall" && (
          <button className="action" onClick={() => setSound(!sound)}>
            {sound ? "قطع بوق" : "فعال‌کردن بوق"}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <div className={compact ? "order-board-grid" : "stack"}>
      {orders
        .filter((order) => order.code.includes(filter.toUpperCase().trim()))
        .map((order) => {
          const tickets = order.tickets.map((ticket) => (
              <section className="order-ticket" data-tone={ticket.state==="review"?"wait":ticket.state==="rejected"?"bad":"good"} key={ticket.stall}>
                <div className="spread">
                  <b>{names[ticket.stall]}</b>
                  <small className="state-tag">
                    نسخه {number(ticket.version)} · {labels[ticket.state]}
                  </small>
                </div>
                <ul>
                  {ticket.lines.map((line) => (
                    <li key={line.id}>
                      {line.title} × {number(line.qty)}
                    </li>
                  ))}
                </ul>
              </section>
          ));
          const address = order.address && <p>{order.address} · {order.phone}</p>;
          return (
          <article className={compact ? "panel order-board-card" : "panel"} key={order.id}>
            <div className="spread">
              <h2>
                فیش <b dir="ltr">{order.code}</b>
              </h2>
              <span className="pill">{labels[order.dispatch]}</span>
            </div>
            <small>
              {new Date(order.created).toLocaleString("fa-IR", {
                timeZone: "Asia/Tehran",
              })}{" "}
              {order.customer && " · " + order.customer}
            </small>
            {order.hold && (
              <p className="alert">شروع پخت متوقف است: {order.hold}</p>
            )}
            {!order.formal && order.dispatch === "waiting" && (
              <p className="alert">درخواست بررسی اولیه — پخت را شروع نکنید.</p>
            )}
            {order.due && (
              <p>
                موعد مشترک بسته‌بندی:{" "}
                {new Date(order.due).toLocaleTimeString("fa-IR", {
                  timeZone: "Asia/Tehran",
                })}
              </p>
            )}
            {!compact && tickets}
            {order.total !== undefined && (
              <div className="invoice-strip" data-tone={order.paid?"good":"wait"}><strong>جمع فاکتور · {number(order.total)} تومان</strong><span className="state-tag">
                {order.paid ? "وصول تأیید شده" : "پرداخت تأیید نشده"} ·{" "}
                {labels[order.method || ""]}</span>
              </div>
            )}
            {compact ? (
              <details className="order-board-details">
                <summary>جزئیات فیش · {number(order.tickets.length)} غرفه</summary>
                {tickets}
                {address}
              </details>
            ) : address}
            <OrderControls {...props} order={order} onDone={refresh} />
            {order.audit && (
              <details>
                <summary>سابقه ثبت تصمیم‌ها</summary>
                {order.audit.map((item, index) => (
                  <p key={index}>
                    <small>
                      {item.by} · {item.action} · {item.note}
                    </small>
                  </p>
                ))}
              </details>
            )}
          </article>
          );
        })}
      </div>
      {!orders.some((order) =>
        order.code.includes(filter.toUpperCase().trim()),
      ) && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}
    </div>
  );
}
