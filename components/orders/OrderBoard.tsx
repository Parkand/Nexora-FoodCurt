"use client";
import Notifications from "../workspace/Notifications";
import { useState, useEffect, useCallback, useRef, useId, type ReactNode } from "react";
import type { Actor, Order, Ticket, Dish } from "@/domain/types";
import { canDecide } from "@/domain/rules";
import { post, number, msg, labels } from "../shared/client";
import OrderControls, { getOrderActions, orderActionLabel } from "./OrderControls";
import { getActionVisual, operationsActionSlots } from "./orderActionVisuals";
import EmptyQueue from "./EmptyQueue";
import SitePrintPilot from "../operations/SitePrintPilot";
import courierStyles from "./CourierDialog.module.css";
import { Bike, Check, CircleHelp, Clock, Package, PackageCheck, RotateCcw, Truck, UserCheck, X } from "lucide-react";
import { StallMark } from "../stalls/StallPicker";

const dispatchBadges = {
  waiting: { icon: Clock, tone: "warning" },
  queued: { icon: PackageCheck, tone: "payment" },
  assigned: { icon: UserCheck, tone: "dispatch" },
  route: { icon: Bike, tone: "info" },
  delivered: { icon: Check, tone: "success" },
  returned: { icon: RotateCcw, tone: "attention" },
  unclaimed: { icon: Truck, tone: "neutral" },
  cancelled: { icon: X, tone: "danger" },
} satisfies Record<Order["dispatch"], { icon: typeof Check; tone: string }>;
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
  printSettings?: import('@/domain/print-routing').PrintSettings;
};
function InventoryMarkers({ tickets, names, stalls }: { tickets: Ticket[]; names: BoardProps["names"]; stalls: BoardProps["stalls"] }) {
  if (!tickets.length) return null;
  return (
    <div className="inventory-markers" role="group" aria-label="تأیید موجودی غرفه‌ها">
      <small>تأیید موجودی</small>
      {tickets.map((ticket) => {
        const tone = ticket.state === "review" ? "warning" : ticket.state === "rejected" ? "danger" : "success";
        const name = names[ticket.stall] || stalls.find((stall) => stall.id === ticket.stall)?.name || ticket.stall;
        const state = tone === "success" ? "موجودی تأیید شده" : tone === "danger" ? "موجودی تأیید نشد" : "در انتظار تأیید موجودی";
        return <span className="inventory-marker" key={ticket.stall}>
          <button type="button" className="inventory-dot" data-status-tone={tone} aria-label={`${name} — ${state}`} onClick={(event) => event.currentTarget.focus()}>
            {tone === "success" && <Check size={12} aria-hidden="true" />}
            {tone === "danger" && <X size={12} aria-hidden="true" />}
          </button>
          <span className="inventory-tooltip" aria-hidden="true"><strong>{name}</strong><span>{state}</span></span>
        </span>;
      })}
    </div>
  );
}

function OrderDialog({ code, kitchen, courier, actions, cardMeta, children }: {
  code: string;
  kitchen: boolean;
  courier: boolean;
  actions?: Record<string, string>;
  cardMeta?: ReactNode;
  children: (action: string) => ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const tooltipPrefix = useId();
  const [selection, setSelection] = useState<string | null>(null);
  function open(action = "") {
    dialog.current?.showModal();
    setSelection(action);
  }
  return (
    <>
      {actions && <div className="order-quick-actions" role="group" aria-label="اقدام‌های فاکتور">
        {operationsActionSlots.map(([key, fallback]) => {
          const { icon: Icon, tone } = getActionVisual(key);
          const enabled = !!actions[key];
          const label = actions[key] ?? fallback;
          const tooltipId = `${tooltipPrefix}-${key}`;
          if (!enabled) return <span key={key} className="order-disabled-slot" tabIndex={0}
            role="group" aria-label={label} aria-describedby={tooltipId} onClick={(event) => event.currentTarget.focus()}>
            <button type="button" className="order-quick-action" data-status-tone={tone} disabled aria-label={label}>
              <Icon size={17} aria-hidden="true" />
            </button>
            <span id={tooltipId} className="order-disabled-tooltip" role="tooltip">{label} — برای این فاکتور در دسترس نیست</span>
          </span>;
          return <button type="button" key={key} className="order-quick-action" data-status-tone={tone}
            aria-label={label} title={label} onClick={() => open(key)}>
            <Icon size={17} aria-hidden="true" />
          </button>;
        })}
      </div>}
      {cardMeta}
      <button type="button" className="action order-dialog-trigger" onClick={() => open()}>{courier ? "جزئیات و اقدامات" : kitchen ? "جزئیات / اقدام" : "جزئیات / ویرایش"}</button>
      <dialog ref={dialog} className={courier ? `order-dialog ${courierStyles.dialog}` : "order-dialog"} aria-label={`جزئیات فاکتور ${code}`} onClose={() => setSelection(null)}>
        <div className="spread order-dialog-header">
          <h2>جزئیات فاکتور <b dir="ltr">{code}</b></h2>
          <button type="button" className="action" onClick={() => dialog.current?.close()}>بستن</button>
        </div>
        {selection !== null && <div className="stack order-dialog-body">{children(selection)}</div>}
      </dialog>
    </>
  );
}

export default function OrderBoard(props: BoardProps) {
  const { user, initial, names } = props;
  const kitchen = user.role === "stall" && props.kitchenCards === true;
  const courier = user.role === "courier";
  const operations = ["manager", "operations"].includes(user.role);
  const compact = kitchen || courier || operations;
  const [orders, setOrders] = useState(initial),
    [filter, setFilter] = useState(props.code || ""),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [loading, setLoading] = useState(false),
    [sound, setSound] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const latest = useRef(orders);
  latest.current = orders;
  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setOrders(await post<DisplayOrder[]>("orders", {}));
      setError("");
    } catch (error) {
      setError(msg(error));
    } finally {
      setLoading(false);
      setReady(true);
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
  const query = filter.toUpperCase().trim(),
    visible = orders.filter((order) => order.code.includes(query)),
    hasQueue = ["manager", "operations", "stall", "courier"].includes(user.role);
  return (
    <div className="stack">
      {!["manager","operations"].includes(user.role)&&<Notifications />}
      <div className="spread">
        <input
          ref={search}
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
      {error && <div className="spread" role="alert">
        <p className="alert">{error}</p>
        <button type="button" className="action" disabled={loading} onClick={() => void refresh()}>
          {loading ? "در حال تلاش…" : "تلاش دوباره"}
        </button>
      </div>}
      {!error && !ready && !orders.length && <p className="empty" role="status">در حال بارگیری فاکتورها…</p>}
      {visible.length > 0 && <div className={compact ? "order-board-grid" : "stack"}>
      {visible.map((order) => {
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
          const { icon: StatusIcon, tone } = dispatchBadges[order.dispatch] ?? { icon: CircleHelp, tone: "neutral" };
          const statusLabel = labels[order.dispatch] ?? "وضعیت نامشخص";
          const actions = operations ? Object.fromEntries(Object.entries(getOrderActions({ order, user, demo: props.demo }))
            .map(([key, label]) => [key, orderActionLabel(key, label, order)])) : undefined;
          const notes = <>
            {order.hold && <p className="alert">شروع پخت متوقف است: {order.hold}</p>}
            {!order.formal && order.dispatch === "waiting" && <p className="alert">درخواست بررسی اولیه — پخت را شروع نکنید.</p>}
            {!courier && order.due && <p>موعد مشترک بسته‌بندی: {new Date(order.due).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran" })}</p>}
          </>;
          return (
          <article className={operations ? "panel order-board-card operations-order-card" : compact ? "panel order-board-card" : "panel"} key={order.id}>
            <div className="spread">
              <h2>
                فاکتور <b dir="ltr">{order.code}</b>
              </h2>
              {courier ? <span className={courierStyles.dispatchBadge} data-status-tone={tone}>
                <StatusIcon size={15} strokeWidth={2.5} aria-hidden="true" />
                {statusLabel}
              </span> : <span className="pill order-dispatch-status" data-status-tone={tone}>{statusLabel}</span>}
            </div>
            <small>
              {new Date(order.created).toLocaleString("fa-IR", {
                timeZone: "Asia/Tehran",
              })}{" "}
              {order.customer && " · " + order.customer}
            </small>
            {operations ? <div className="order-card-notes">{notes}</div> : notes}
            {!compact && tickets}
            {order.total !== undefined && (
              <div className="invoice-strip" data-tone={order.paid?"good":"wait"}><strong>جمع فاکتور · {number(order.total)} تومان</strong><span className="state-tag">
                {order.paid ? "وصول تأیید شده" : "پرداخت تأیید نشده"} ·{" "}
                {labels[order.method || ""]}{order.counterTender === "cash" ? " · نقدی" : order.counterTender === "card" ? " · کارت‌خوان کانتر" : ""}</span>
              </div>
            ) || (operations && <div className="order-invoice-placeholder" />)}
            {compact ? (
              <>
                <OrderDialog code={order.code} kitchen={kitchen} courier={courier}
                  actions={actions}
                  cardMeta={courier ? <>
                  <small>{number(order.tickets.length)} غرفه · {number(order.tickets.reduce((total, ticket) => total + ticket.lines.reduce((count, line) => count + line.qty, 0), 0))} قلم</small>
                  {order.address && <p>{order.address}</p>}
                </> : kitchen ? order.tickets.map((ticket) => (
                  <div className="spread" key={ticket.stall}>
                    <small>{names[ticket.stall]} · {number(ticket.lines.reduce((count, line) => count + line.qty, 0))} قلم</small>
                    <small className="state-tag" data-tone={ticket.state === "rejected" ? "bad" : ticket.state === "review" ? "wait" : "good"}>{labels[ticket.state]}</small>
                  </div>
                )) : (
                  <>
                    <div className="order-card-inventory"><InventoryMarkers tickets={order.tickets} names={names} stalls={props.stalls} /></div>
                    <div className="order-card-payment-note">{!order.hold && order.dispatch === "waiting" && order.method === "transfer" && !order.paid && <p>در انتظار تأیید وصول کارت‌به‌کارت</p>}</div>
                  </>
                )}>
                  {(action) => <>
                    {courier && order.due && <p>موعد مشترک بسته‌بندی: {new Date(order.due).toLocaleTimeString("fa-IR", { timeZone: "Asia/Tehran" })}</p>}
                    {courier ? courierTickets : tickets}
                    {address}
                    {operations && !action && props.printSettings && <SitePrintPilot key={order.id} order={order} names={names} settings={props.printSettings} />}
                    {courier ? <section className={`panel order-board-card ${courierStyles.actions}`} aria-label="اقدامات مأموریت">
                      <h2>اقدامات مأموریت</h2>
                      <OrderControls {...props} order={order} onDone={refresh} />
                    </section> : (!operations || action) && <OrderControls key={action} {...props} order={order} presetAction={action || undefined} onDone={refresh} />}
                    {audit}
                  </>}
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
      </div>}
      {!error && ready && !visible.length && (hasQueue
        ? orders.length === 0
          ? <EmptyQueue variant="none" role={user.role} />
          : <EmptyQueue variant="filter" role={user.role} query={query} onClear={() => { setFilter(""); search.current?.focus(); }} />
        : <EmptyQueue variant="role" role={user.role} />)}
    </div>
  );
}
