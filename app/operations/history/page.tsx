import Link from "next/link";
import { ReceiptText } from "lucide-react";
import Title from "@/components/shared/PageTitle";
import { labels, number } from "@/components/shared/client";
import { operationsRoles } from "@/domain/navigation";
import { orderDate, orderTimeZone, persianDay } from "@/domain/order-date";
import { requireRole } from "@/server/workspace";
import { historyPageSize, operationsReceipts } from "@/server/orders";
import { catalog } from "@/server/catalog";
import ReceiptCalendar from "./ReceiptCalendar";
import ReceiptDetails from "./ReceiptDetails";
import ReceiptRating from "./ReceiptRating";
import styles from "./ReceiptHistory.module.css";

const route = "/operations/history";
const timestamp = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
  timeZone: orderTimeZone, dateStyle: "medium", timeStyle: "short",
});
const latinDigits = (value: string) => value.replace(/[۰-۹٠-٩]/g, (digit) =>
  String(digit.charCodeAt(0) & 15));

export default async function Page({ searchParams }: {
  searchParams: Promise<{ date?: string | string[]; page?: string | string[] }>;
}) {
  const user = await requireRole(operationsRoles);
  const params = await searchParams;
  const entered = typeof params.date === "string" ? params.date.slice(0, 32) : "";
  const date = latinDigits(entered.trim()).replaceAll("/", "-");
  const gregorian = date ? orderDate(date) : null;
  const invalid = Array.isArray(params.date) || Boolean(date && !gregorian);
  const page = typeof params.page === "string" && /^[1-9]\d{0,6}$/.test(params.page) ? Number(params.page) : 1;
  const [{ orders, more }, data] = invalid
    ? [{ orders: [], more: false }, null]
    : await Promise.all([operationsReceipts(user, { date: gregorian, page }), catalog()]);
  const names = new Map(data?.stalls.map(({ id, name }) => [id, name]));
  const paramsFor = (target: number) => route + "?" + new URLSearchParams({ ...(date ? { date } : {}), page: String(target) });
  const today = persianDay();
  return (
    <div className={styles.history} dir="rtl">
      <Title title="سابقه فاکتورها" tag="RECEIPT HISTORY" />
      <ReceiptCalendar key={`${entered}:${invalid}`} entered={entered} selected={gregorian ? date : ""}
        invalid={invalid} today={today}
        initial={gregorian ? persianDay(new Date(gregorian + "T12:00:00Z")) : today} />
      {invalid ? <p className={styles.error} id="receipt-date-error" role="alert">تاریخ شمسی معتبر نیست؛ از تقویم استفاده کنید یا تاریخ را با قالب سال/ماه/روز وارد کنید.</p> : (
        <section className={styles.results} aria-label="فاکتورهای ثبت‌شده">
          <div className={styles.resultsHeading}><h2>فاکتورهای ثبت‌شده</h2><span>ترتیب نمایش: از جدید به قدیم</span></div>
          {!orders.length && <p className={styles.empty}>{page > 1 ? "در این صفحه فاکتوری وجود ندارد." : "فاکتوری برای نمایش پیدا نشد."}</p>}
          {orders.length > 0 && <ol className={styles.cards} start={(page - 1) * historyPageSize + 1}>
            {orders.map((order) => {
              const status = labels[order.dispatch] ?? order.dispatch;
              const tone = status.includes("تحویل شد") ? "success" : status.includes("لغو") ? "danger" : "pending";
              return <li className={styles.card} key={order.id}>
                <div className={styles.cardTop}><span className={styles.receiptIcon}><ReceiptText size={18} aria-hidden="true" /></span><span className={styles.badge} data-tone={tone}>{status}</span></div>
                <h3 className={styles.code}>فاکتور <bdi>{order.code}</bdi></h3>
                <time className={styles.timestamp} dateTime={order.created}>{timestamp.format(new Date(order.created))}</time>
                {user.role === "manager" && <ReceiptRating key={`${order.id}:${order.rev}`} id={order.id} rev={order.rev} rating={order.staffRating} />}
                <ReceiptDetails code={String(order.code)}>
                  <p className={styles.detailsMeta}><time dateTime={order.created}>{timestamp.format(new Date(order.created))}</time><span className={styles.badge} data-tone={tone}>{status}</span></p>
                  {order.statusReason && <p><strong>دلیل عدم تحویل / وضعیت:</strong> {order.statusReason}</p>}
                  {!order.tickets.length && <p>آیتمی برای این فاکتور ثبت نشده است.</p>}
                  {order.tickets.map((ticket) => <section key={ticket.stall} className={styles.ticket}>
                    <h3>{names.get(ticket.stall) ?? "غرفه"} · {labels[ticket.state] ?? ticket.state}</h3>
                    <ul>{ticket.lines.map((line) => <li key={line.id}>{line.title} × {number(line.qty)}</li>)}</ul>
                  </section>)}
                </ReceiptDetails>
              </li>;
            })}
          </ol>}
          <nav className={styles.pagination} aria-label="صفحه‌بندی فاکتورها">
            {page > 1 && <Link href={paramsFor(page - 1)}>صفحه قبل</Link>}
            <span aria-current="page">صفحه {number(page)}</span>
            {more && page < 9_999_999 && <Link href={paramsFor(page + 1)}>صفحه بعد</Link>}
          </nav>
        </section>
      )}
    </div>
  );
}
