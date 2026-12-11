import Link from "next/link";
import Title from "@/components/shared/PageTitle";
import { labels, number } from "@/components/shared/client";
import { operationsRoles } from "@/domain/navigation";
import { orderDate, orderTimeZone, persianDay } from "@/domain/order-date";
import { requireRole } from "@/server/workspace";
import { historyPageSize, operationsReceipts } from "@/server/orders";
import { catalog } from "@/server/catalog";
import ReceiptCalendar from "./ReceiptCalendar";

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
  return (
    <div className="stack">
      <Title title="سابقه فیش‌ها" tag="RECEIPT HISTORY" />
      <section className="stack" aria-label="جست‌وجوی فیش بر اساس تاریخ ثبت">
        <form action={route} className="stack" style={{ maxWidth: "26rem" }}>
          <label htmlFor="receipt-date">تاریخ شمسی ثبت فیش (مثال: ۱۴۰۵/۰۹/۲۰)</label>
          <input id="receipt-date" name="date" dir="ltr" defaultValue={entered} maxLength={32} aria-invalid={invalid} />
          <div className="spread"><button className="action" type="submit">جست‌وجو</button><Link href={route}>همه تاریخ‌ها</Link></div>
        </form>
        <ReceiptCalendar key={date} selected={date} initial={gregorian ? persianDay(new Date(gregorian + "T12:00:00Z")) : persianDay()} />
      </section>
      {invalid ? <p role="alert">تاریخ شمسی معتبر نیست؛ از تاریخ‌نگار استفاده کنید یا تاریخ را با قالب سال/ماه/روز وارد کنید.</p> : (
        <>
          <p>ترتیب نمایش: از قدیمی به جدید</p>
          {!orders.length && <p>{page > 1 ? "در این صفحه فیشی وجود ندارد." : "فیشی برای نمایش پیدا نشد."}</p>}
          {orders.length > 0 && <ol className="stack" start={(page - 1) * historyPageSize + 1}>
            {orders.map((order) => <li key={order.id}>
              <details>
                <summary>فیش <b dir="ltr">{order.code}</b> · <time dateTime={order.created}>{timestamp.format(new Date(order.created))}</time> · {labels[order.dispatch] ?? order.dispatch}</summary>
                {order.tickets.map((ticket) => <section key={ticket.stall}>
                  <h3>{names.get(ticket.stall) ?? "غرفه"} · {labels[ticket.state] ?? ticket.state}</h3>
                  <ul>{ticket.lines.map((line) => <li key={line.id}>{line.title} × {number(line.qty)}</li>)}</ul>
                </section>)}
              </details>
            </li>)}
          </ol>}
          <nav className="spread" aria-label="صفحه‌بندی فیش‌ها">
            {page > 1 && <Link href={paramsFor(page - 1)}>صفحه قبل</Link>}
            <span aria-current="page">صفحه {number(page)}</span>
            {more && page < 9_999_999 && <Link href={paramsFor(page + 1)}>صفحه بعد</Link>}
          </nav>
        </>
      )}
    </div>
  );
}
