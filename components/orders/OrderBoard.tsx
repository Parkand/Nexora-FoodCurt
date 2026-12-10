"use client";
import Notifications from "../workspace/Notifications";
import { useState, useEffect, useCallback, useRef, type ReactNode } from "react";
import type { Actor, Order, Ticket, Dish } from "@/domain/types";
import { canDecide } from "@/domain/rules";
import { post, number, msg, labels } from "../shared/client";
import OrderControls from "./OrderControls";
import courierStyles from "./CourierDialog.module.css";
import { Bike, Check, CircleHelp, Clock, Package, PackageCheck, RotateCcw, Truck, UserCheck, X } from "lucide-react";
import { StallMark } from "../stalls/StallPicker";

const dispatchBadges: Record<string, { icon: typeof Check; tone: string }> = {
  waiting: { icon: Clock, tone: "amber" },
  queued: { icon: PackageCheck, tone: "teal" },
  assigned: { icon: UserCheck, tone: "purple" },
  route: { icon: Bike, tone: "blue" },
  delivered: { icon: Check, tone: "green" },
  returned: { icon: RotateCcw, tone: "orange" },
  unclaimed: { icon: Truck, tone: "neutral" },
  cancelled: { icon: X, tone: "red" },
};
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
  kitchenCards?: boolean;
};
function OrderDialog({ code, kitchen, courier, children }: { code: string; kitchen: boolean; courier: boolean; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="action order-dialog-trigger" onClick={() => {
        dialog.current?.showModal();
        setOpen(true);
      }}>{courier ? "جزئیات و اقدامات" : kitchen ? "جزئیات / اقدام" : "جزئیات / ویرایش"}</button>
      <dialog ref={dialog} className={courier ? `order-dialog ${courierStyles.dialog}` : "order-dialog"} aria-label={`جزئیات فیش ${code}`} onClose={() => setOpen(false)}>
        <div className="spread order-dialog-header">
          <h2>جزئیات فیش <b dir="ltr">{code}</b></h2>
          <button type="button" className="action" onClick={() => dialog.current?.close()}>بستن</button>
        </div>
        {open && <div className="stack order-dialog-body">{children}</div>}
      </dialog>
    </>
  );
}

export default function OrderBoard(props: BoardProps) {
  const { user, initial, names } = props;
  const kitchen = user.role === "stall" && props.kitchenCards === true;
  const courier = user.role === "courier";
  const compact = kitchen || courier || ["manager", "operations"].includes(user.role);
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
          const courierTickets = courier && order.tickets.length > 0 && (
            <ul className={courierStyles.stalls} aria-label="غرفه‌ها و اقلام سفارش" role="list">
              {order.tickets.map((ticket) => {
                const stall = props.stalls.find((item) => item.id === ticket.stall) ?? {id: ticket.stall, name: names[ticket.stall] || "غرفه"};
                return <li key={ticket.stall} className={courierStyles.row}>
                  <span className={courierStyles.mark} aria-hidden="true"><Package size={15} /><StallMark stall={stall} /></span>
                  <div className={courierStyles.stallInfo}>
                    <div className={courierStyles.rowTitle}>
                      <strong>{stall.name}</strong>
                      <small className="state-tag" data-tone={ticket.state === "review" ? "wait" : ticket.state === "rejected" ? "bad" : "good"}>نسخه {number(ticket.version)} · {labels[ticket.state]}</small>
                    </div>
                    <span className={courierStyles.lines}>{ticket.lines.map((line) => `${line.title} × ${number(line.qty)}`).join("، ")}</span>
                  </div>
                </li>;
              })}
            </ul>
          );
          const audit = order.audit && (
            <details>
              <summary>سابقه ثبت تصمیم‌ها</summary>
              {order.audit.map((item, index) => (
                <p key={index}><small>{item.by} · {item.action} · {item.note}</small></p>
              ))}
            </details>
          );
          return (
          <article className={compact ? "panel order-board-card" : "panel"} key={order.id}>
            <div className="spread">
              <h2>
                فیش <b dir="ltr">{order.code}</b>
              </h2>
              {courier ? (() => {
                const { icon: StatusIcon, tone } = dispatchBadges[order.dispatch] ?? { icon: CircleHelp, tone: "neutral" };
                return <span className={courierStyles.dispatchBadge} data-tone={tone}>
                  <StatusIcon size={15} strokeWidth={2.5} aria-hidden="true" />
                  {labels[order.dispatch] ?? "وضعیت نامشخص"}
                </span>;
              })() : <span className="pill">{labels[order.dispatch]}</span>}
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
            {!courier && order.due && (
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
                {labels[order.method || ""]}{order.counterTender === "cash" ? " · نقدی" : order.counterTender === "card" ? " · کارت‌خوان کانتر" : ""}</span>
              </div>
            )}
            {compact ? (
              <>
                {courier ? <>
                  <small>{number(order.tickets.length)} غرفه · {number(order.tickets.reduce((total, ticket) => total + ticket.lines.reduce((count, line) => count + line.qty, 0), 0))} قلم</small>
                  {order.address && <p>{order.address}</p>}
                </> : kitchen ? order.tickets.map((ticket) => (
                  <div className="spread" key={ticket.stall}>
                    <small>{names[ticket.stall]} · {number(ticket.lines.reduce((count, line) => count + line.qty, 0))} قلم</small>
                    <small className="state-tag" data-tone={ticket.state === "rejected" ? "bad" : ticket.state === "review" ? "wait" : "good"}>{labels[ticket.state]}</small>
                  </div>
                )) : (
                  <>
                    <small>تأیید موجودی: {number(order.tickets.filter((ticket) => ["accepted", "cooking", "ready"].includes(ticket.state)).length)} از {number(order.tickets.length)} غرفه</small>
                    {!order.hold && order.dispatch === "waiting" && order.method === "transfer" && !order.paid && <p>در انتظار تأیید وصول کارت‌به‌کارت</p>}
                  </>
                )}
                <OrderDialog code={order.code} kitchen={kitchen} courier={courier}>
                  {courier && order.due && <p>موعد مشترک بسته‌بندی: {new Date(order.due).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran" })}</p>}
                  {courier ? courierTickets : tickets}
                  {address}
                  {courier ? <section className={`panel order-board-card ${courierStyles.actions}`} aria-label="اقدامات مأموریت">
                    <h2>اقدامات مأموریت</h2>
                    <OrderControls {...props} order={order} onDone={refresh} />
                  </section> : <OrderControls {...props} order={order} onDone={refresh} />}
                  {audit}
                </OrderDialog>
              </>
            ) : (
              <>
                {address}
                <OrderControls {...props} order={order} onDone={refresh} />
                {audit}
              </>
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
