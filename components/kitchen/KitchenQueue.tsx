"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { Bell, Check, Clock, FileText, PackageCheck, Printer, Send, TriangleAlert, X } from "lucide-react";
import type { Ticket } from "@/domain/types";
import Notifications from "../workspace/Notifications";
import { labels, msg, number, post } from "../shared/client";
import type { BoardProps, DisplayOrder } from "../orders/OrderBoard";
import { printKitchenReceipt } from "./printKitchenReceipt";
import palette from "../../app/kitchen-status-tokens.module.css";
import styles from "./KitchenQueue.module.css";
import { useMemo } from "react";
import type { Dish } from "@/domain/types";
import { quoteIsOpen, ticketPreparation } from "@/domain/order-policy";
import TicketPreparation from "../orders/TicketPreparation";

const stamp = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });
const time = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", timeStyle: "short" });
const ticketTones = { review: "wait", accepted: "good", cooking: "neutral", ready: "good", rejected: "bad" } as const satisfies Record<Ticket["state"], "wait" | "good" | "neutral" | "bad">;
const choices = {
  accept: { title: "تأیید موجودی", icon: Check, tone: "good" },
  print: { title: "تأیید و چاپ", icon: Printer, tone: "good" },
  reject: { title: "گزارش مشکل", icon: TriangleAlert, tone: "bad" },
  delay: { title: "اعلام تأخیر", icon: Clock, tone: "wait" },
  ready: { title: "بسته‌بندی شد", icon: PackageCheck, tone: "good" },
} as const;
type Choice = keyof typeof choices;
const soundPreference = "nexora-foodcurt:kitchen-beep-enabled";

export default function KitchenQueue({ initial, user, names, code = "", seconds, dishes }: BoardProps) {
  const catalog = useMemo(() => new Map(dishes.map((dish) => [dish.id, dish])), [dishes]);
  const [orders, setOrders] = useState(initial);
  const [filter, setFilter] = useState(code);
  const [sound, setSound] = useState<"off" | "waiting" | "on">("off");
  const [soundError, setSoundError] = useState("");
  const [error, setError] = useState("");
  const latest = useRef(initial);
  const request = useRef(0);
  const audio = useRef<AudioContext | null>(null);
  const stall = user.stall;
  const refresh = useCallback(async () => {
    const id = ++request.current;
    try {
      const rows = await post<DisplayOrder[]>("orders", {});
      if (id !== request.current) return;
      latest.current = rows;
      setOrders(rows);
      setError("");
    } catch (e) {
      if (id === request.current) setError(msg(e));
    }
  }, []);
  useEffect(() => {
    const timer = setInterval(() => void refresh(), 6000);
    return () => { clearInterval(timer); request.current++; };
  }, [refresh]);
  const startSound = useCallback(async (remember: boolean) => {
    let context: AudioContext | undefined;
    try {
      context = audio.current ??= new AudioContext();
      if (context.state !== "running") await context.resume();
      if (audio.current !== context || context.state !== "running") return;
      if (remember) {
        try { window.localStorage.setItem(soundPreference, "1"); } catch { /* Storage can be unavailable. */ }
      }
      setSoundError("");
      setSound("on");
    } catch {
      if (remember && (!context || audio.current === context)) setSoundError("مرورگر نتوانست صدای اعلان را فعال کند.");
    }
  }, []);
  useEffect(() => {
    try {
      if (window.localStorage.getItem(soundPreference) === "1") {
        setSound("waiting");
        void startSound(false);
      }
    } catch { /* Storage can be unavailable. */ }
    return () => {
      const context = audio.current;
      audio.current = null;
      if (context) void context.close().catch(() => {});
    };
  }, [startSound]);
  const soundEnabled = sound !== "off";
  useEffect(() => {
    if (!soundEnabled) return;
    // Web Audio may require a fresh user gesture after navigation or reload.
    const unlock = () => { if (audio.current?.state !== "running") void startSound(false); };
    window.addEventListener("click", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("click", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
  }, [soundEnabled, startSound]);
  useEffect(() => {
    if (!soundEnabled) return;
    const timer = setInterval(() => {
      const context = audio.current;
      if (context?.state !== "running" || !latest.current.some((order) =>
        !order.hold && order.dispatch === "waiting" && order.tickets.some((t) => t.stall === stall && (
          t.state === "review" || (order.formal && t.state === "accepted")
        ))
      )) return;
      const beep = context.createOscillator();
      const level = context.createGain();
      level.gain.value = 0.045;
      beep.connect(level).connect(context.destination);
      beep.start();
      beep.stop(context.currentTime + 0.18);
      beep.onended = () => { beep.disconnect(); level.disconnect(); };
    }, seconds * 1000);
    return () => clearInterval(timer);
  }, [soundEnabled, seconds, stall]);

  const visible = orders.flatMap((order) => {
    const ticket = order.tickets.find((t) => t.stall === stall);
    return ticket && order.code.includes(filter.trim().toUpperCase()) ? [{ order, ticket }] : [];
  });
  return (
    <div className={`stack ${palette.scope}`} dir="rtl" data-kitchen-queue="">
      <Notifications />
      <div className={styles.toolbar}>
        <input type="search" aria-label="جست‌وجوی کد پیگیری" placeholder="جست‌وجوی کد پیگیری" value={filter} onChange={(e) => setFilter(e.target.value)} />
        {sound === "off" ? (
          <button type="button" className={styles.button} onClick={() => void startSound(true)}>
            <Bell aria-hidden="true" /> فعال‌کردن بوق
          </button>
        ) : (
          <span className={styles.soundStatus} role="status">
            {sound === "on" ? "بوق فعال است" : "بوق فعال است؛ برای شروع صدا یک‌بار روی صفحه کلیک کنید."}
          </span>
        )}
      </div>
      {soundError && <p className={styles.warning} data-tone="bad" role="alert">{soundError}</p>}
      {error && <p className={styles.warning} data-tone="bad" role="alert">{error}</p>}
      <div className={styles.grid}>
        {visible.map(({ order, ticket }) => <KitchenCard key={order.id} order={order} ticket={ticket} name={names[ticket.stall] || ticket.stall} catalog={catalog} refresh={refresh} />)}
      </div>
      {!visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}
    </div>
  );
}

function KitchenCard({ order, ticket, name, catalog, refresh }: { order: DisplayOrder; ticket: Ticket; name: string; catalog: ReadonlyMap<string, Dish>; refresh: () => Promise<void> }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pending = useRef(false);
  const id = useId();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [printError, setPrintError] = useState("");
  const open = !["delivered", "cancelled", "returned", "unclaimed"].includes(order.dispatch);
  const expired = ticket.state === "review" && !quoteIsOpen(order.quoteUntil);
  const preparation = ticketPreparation(ticket.lines, catalog);
  const canAccept = open && !order.hold && ticket.state === "review" && !expired;
  const available: Record<Choice, boolean> = {
    accept: canAccept,
    print: canAccept,
    reject: open && ticket.state !== "ready",
    delay: open && (ticket.state === "accepted" || ticket.state === "cooking"),
    ready: open && ticket.state === "cooking",
  };
  const action = choice && available[choice] ? choice : null;
  const showActions = Object.values(available).some(Boolean) || (open && ticket.state === "review");
  const warning = order.hold ? `شروع پخت متوقف است: ${order.hold}` : !order.formal && order.dispatch === "waiting" ? "درخواست بررسی اولیه — پخت را شروع نکنید." : null;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!action || pending.current) return;
    if ((action === "accept" || action === "print") && !quoteIsOpen(order.quoteUntil)) {
      setChoice(null);
      setError("مهلت تأیید موجودی این فاکتور گذشته است.");
      return;
    }
    const form = new FormData(e.currentTarget);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await post<{ ok: boolean }>("command", {
        action: action === "print" ? "accept" : action,
        id: order.id,
        rev: order.rev,
        stall: ticket.stall,
        ...(action === "reject" ? { note: String(form.get("note") || "").trim() } : {}),
        ...(form.has("minutes") ? { minutes: Number(form.get("minutes")) } : {}),
      });
      if (!result.ok) throw new Error("عملیات ناموفق بود.");
      setChoice(null);
      if (action === "print") {
        try { printKitchenReceipt(order, { ...ticket, state: "accepted" }, name); }
        catch { setError("موجودی تأیید شد، اما پنجرهٔ چاپ باز نشد. از دکمهٔ چاپ فاکتور روی کارت استفاده کنید."); }
      }
    } catch (e) { setError(msg(e)); }
    finally {
      await refresh();
      pending.current = false;
      setBusy(false);
    }
  }

  function openDetails(next: Choice | null = null) {
    if (pending.current || (next && !available[next])) return;
    setChoice(next);
    setError("");
    dialog.current?.showModal();
  }

  return (
    <article className={styles.card}>
      <div className={styles.row}>
        <h2>فاکتور <bdi>{order.code}</bdi></h2>
        <span className={styles.badge} data-state={ticket.state} data-tone={ticketTones[ticket.state]}>{labels[ticket.state]}</span>
      </div>
      <p className={styles.meta}>{name} · نسخهٔ {number(ticket.version)} · {stamp.format(new Date(order.created))}</p>
      <div className={styles.summary}>
        <span>{number(ticket.lines.reduce((sum, line) => sum + line.qty, 0))} عدد از {number(ticket.lines.length)} قلم</span>
        <span>{order.due ? `موعد بسته‌بندی: ${time.format(new Date(order.due))}` : labels[order.dispatch]}</span>
      </div>
      {warning && <p className={styles.warning} data-tone="wait">{warning}</p>}
      {printError && <p role="alert" className={styles.warning} data-tone="bad">{printError}</p>}
      <div className={styles.footer} role="group" aria-label="اقدام‌های فاکتور">
        <button type="button" className={`${styles.button} ${styles.actionTile}`} data-variant="details" aria-haspopup="dialog" onClick={() => openDetails()}>
          <FileText aria-hidden="true" /> جزئیات فاکتور
        </button>
        <button type="button" className={`${styles.button} ${styles.actionTile}`} onClick={() => {
          setPrintError("");
          try { printKitchenReceipt(order, ticket, name); } catch { setPrintError("پنجرهٔ چاپ باز نشد. دوباره امتحان کنید."); }
        }}><Printer aria-hidden="true" /> چاپ فاکتور</button>
        {(Object.keys(choices) as Choice[]).map((key) => {
          const { title, icon: Icon, tone } = choices[key];
          return <button key={key} className={`${styles.button} ${styles.actionTile}`} data-tone={tone} type="button" aria-haspopup="dialog" disabled={busy || !available[key]} onClick={() => openDetails(key)}><Icon aria-hidden="true" /> {title}</button>;
        })}
      </div>

      <dialog ref={dialog} className={styles.dialog} aria-labelledby={id} dir="rtl" onCancel={(e) => { if (pending.current) e.preventDefault(); }}>
        <header className={styles.dialogHeader}>
          <div><h2 id={id}>جزئیات فاکتور <bdi>{order.code}</bdi></h2><p className={styles.meta}>{name} · نسخهٔ {number(ticket.version)}</p></div>
          <button type="button" className={styles.button} disabled={busy} onClick={() => dialog.current?.close()}><X aria-hidden="true" /> بستن</button>
        </header>
        <div className={styles.dialogBody}>
          <div className={styles.row}><span className={styles.badge} data-state={ticket.state} data-tone={ticketTones[ticket.state]}>{labels[ticket.state]}</span><small>{stamp.format(new Date(order.created))}</small></div>
          {warning && <p className={styles.warning} data-tone="wait">{warning}</p>}
          {open && expired && <p className={styles.warning} data-tone="wait">مهلت تأیید موجودی این فاکتور گذشته است.</p>}
          {(order.due || ticket.promise) && <p className={styles.meta}>{order.due ? `موعد مشترک بسته‌بندی: ${time.format(new Date(order.due))}` : `زمان اعلامی غرفه: ${time.format(new Date(ticket.promise!))}`}</p>}
          <section className={styles.items} aria-label="اقلام فاکتور">
            <h3>اقلام فاکتور</h3>
            <ul>{ticket.lines.map((line) => <li key={line.id}><span>{line.title}</span><b>{number(line.qty)} عدد</b></li>)}</ul>
          </section>
        </div>
        {(showActions || error) && <footer className={styles.dialogFooter}>
          {showActions && <form className={styles.form} onSubmit={submit}>
            <fieldset className={styles.actions} disabled={busy}>
              <legend>اقدام‌های غرفه</legend>
              <div className={styles.actionGrid}>
                {(Object.keys(choices) as Choice[]).filter((key) => available[key] || (key === "delay" && ticket.state === "review")).map((key) => {
                  const { title, icon: Icon, tone } = choices[key];
                  return <button className={`${styles.button} ${styles.actionTile}`} data-tone={tone} type="button" key={key} disabled={!available[key]} title={!available[key] ? "بعد از تأیید موجودی فعال می‌شود" : undefined} aria-pressed={action === key} onClick={() => { setChoice(action === key ? null : key); setError(""); }}><Icon aria-hidden="true" /> {title}</button>;
                })}
              </div>
            </fieldset>
            {action && <fieldset className={styles.entry} key={action} disabled={busy}>
              {action === "reject" && <label>شرح مشکل<textarea name="note" required minLength={3} maxLength={800} /></label>}
              {(action === "accept" || action === "print") && <TicketPreparation lines={ticket.lines} preparation={preparation} />}
              {action === "delay" && <label>دقیقه تا بسته‌بندی<input name="minutes" type="number" min="1" max="1440" step="1" required /></label>}
              <button className={styles.button} data-tone={choices[action].tone} type="submit">{action === "print" ? <Printer aria-hidden="true" /> : <Send aria-hidden="true" />}{busy ? "در حال ثبت…" : action === "print" ? "ثبت تأیید و چاپ" : "ثبت اقدام"}</button>
            </fieldset>}
          </form>}
          {error && <p className={styles.warning} data-tone="bad" role="alert">{error}</p>}
        </footer>}
      </dialog>
    </article>
  );
}
