import type { Ticket } from "@/domain/types";
import type { DisplayOrder } from "../orders/OrderBoard";
import { labels, number } from "../shared/client";

let activeFrame: HTMLIFrameElement | undefined;
const dateTime = new Intl.DateTimeFormat("fa-IR", { timeZone: "Asia/Tehran", dateStyle: "short", timeStyle: "short" });

export function printKitchenReceipt(order: DisplayOrder, ticket: Ticket, name: string) {
  activeFrame?.remove();
  const frame = document.createElement("iframe");
  frame.title = "چاپ فاکتور غرفه";
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  frame.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;border:0";
  document.body.append(frame);
  activeFrame = frame;
  const dispose = () => {
    frame.remove();
    if (activeFrame === frame) activeFrame = undefined;
  };
  try {
    const doc = frame.contentDocument;
    const view = frame.contentWindow;
    if (!doc || !view) throw new Error("Print frame unavailable");
    doc.title = `فاکتور ${order.code}`;
    doc.documentElement.lang = "fa";
    doc.documentElement.dir = "rtl";
    const style = doc.createElement("style");
    style.textContent = `@page{margin:5mm} *{box-sizing:border-box} body{color:#000;background:#fff;margin:0 auto;max-width:72mm;font:12px/1.65 Tahoma,Arial,sans-serif} h1{font-size:16px;margin:0 0 6px} p{margin:3px 0} table{width:100%;margin-top:8px;border-collapse:collapse} th,td{text-align:right;padding:4px;border-bottom:1px solid #bbb} th:last-child,td:last-child{text-align:left;white-space:nowrap} tr{break-inside:avoid} thead{display:table-header-group}`;
    doc.head.append(style);
    const append = (parent: HTMLElement, tag: string, text?: string) => {
      const item = doc.createElement(tag);
      if (text !== undefined) item.textContent = text;
      parent.append(item);
      return item;
    };
    const heading = append(doc.body, "h1", "فاکتور غرفه ");
    append(heading, "bdi", order.code);
    append(doc.body, "p", `${name} · نسخهٔ ${number(ticket.version)}`);
    append(doc.body, "p", `ثبت فاکتور: ${dateTime.format(new Date(order.created))}`);
    append(doc.body, "p", `وضعیت: ${labels[ticket.state]}`);
    if (order.hold || (!order.formal && order.dispatch === "waiting"))
      append(doc.body, "p", order.hold ? `شروع پخت متوقف است: ${order.hold}` : "بررسی اولیه — پخت را شروع نکنید.");
    const table = append(doc.body, "table");
    const header = append(append(table, "thead"), "tr");
    append(header, "th", "قلم");
    append(header, "th", "تعداد");
    const body = append(table, "tbody");
    for (const line of ticket.lines) {
      const row = append(body, "tr");
      append(row, "td", line.title);
      append(row, "td", number(line.qty));
    }
    view.addEventListener("afterprint", dispose, { once: true });
    view.print();
  } catch (error) {
    dispose();
    throw error;
  }
}
