"use client";
import {SolarPeriod} from "../shared/SolarField";import {periodLabel} from "@/domain/calendar";
import FormulaDisclosure from "./FormulaDisclosure";
import LedgerForm from "./LedgerForm";
import { useState } from "react";
import type { Actor, Formula } from "@/domain/types";
import type { Statement } from "@/server/finance";
import ActionForm from "../shared/ActionForm";
import { post, number, labels } from "../shared/client";
type Props = {
  user: Actor;
  stalls: import("../stalls/StallPicker").StallOption[];
  names: Record<string, string>;
  reports: Statement[];
  formulas: Formula[];
};
export default function StatementForm({
  user,
  names, stalls,
  reports,
  formulas,
}: Props) {
  const [preview, show] = useState<Statement | null>(null);
  return (
    <div className="stack settlement"><section className="panel"><h2>مانده قابل تسویه</h2><p>فروش تحویل‌شده و اصلاحات ثبت‌شده، منهای واریزهای قبلی و سهم هزینه‌های مصوب غرفه.</p><small>ابتدا اسناد واریز را ثبت کنید، سپس هزینه‌های دوره را وارد کنید و پیش‌نمایش سهم هر غرفه را ببینید.</small></section>
      {user.role !== "stall" && <LedgerForm stalls={stalls} />}
      {user.role !== "stall" && (
        <ActionForm
          label="محاسبه دوره"
          submit={async (form) => {
            const weekly = Object.fromEntries(
              Object.keys(names).map((id) => [id, Number(form.get(id))]),
            );
            show(
              await post<Statement>("settle", {
                month: form.get("month"),
                weekly,
                ...Object.fromEntries(
                  ["cashier", "standby", "variable", "carry"].map((key) => [
                    key,
                    Number(form.get(key)),
                  ]),
                ),
                close: form.get("operation") === "close",
              }),
            );
          }}
        >
          <h2>ورودی‌های تسویه (تومان)</h2>
          <div className="field-grid">
            <label>
              دوره مالی (نمایش شمسی)
              <SolarPeriod name="month" />
            </label>
            {(
              [
                ["cashier", "ثابت · حقوق صندوق‌دار"],
                ["standby", "ثابت · آماده‌باش پیک"],
                ["variable", "متغیر · سرویس‌های ارسال"],
                ["carry", "اعتبار انتقالی"],
              ] as const
            ).map(([key, title]) => (
              <label key={key}>
                {title}
                <input
                  type="number"
                  name={key}
                  min="0"
                  required
                  defaultValue="0"
                />
              </label>
            ))}
          </div>
          <small>
            واریزهای خالص از روی اسناد ثبت‌شده همان دوره محاسبه می‌شوند.
          </small>
          <select name="operation">
            <option value="preview">پیش‌نمایش</option>
            {user.role === "manager" && (
              <option value="close">ثبت قطعی و بستن دوره</option>
            )}
          </select>
        </ActionForm>
      )}
      {(user.role === "stall" || formulas.length>0) && (
        <section className="panel">
          <h2>روش‌های اعلام‌شده</h2>
          {formulas.filter(f=>f.status==="approved").map((f) => (
            <FormulaDisclosure key={f.id} formula={f} />
          ))}
          {!formulas.length && "هنوز روشی اعلام نشده است."}
        </section>
      )}
      {(preview
        ? [preview, ...reports.filter((r) => r.month !== preview.month)]
        : reports
      ).map((report) => (
        <article className="panel" key={report.month}>
          <h2>گزارش {periodLabel(report.month)}</h2>
          {reports.some((item) => item.month === report.month) && (
            <a className="action" href={"/api/statement/" + report.month}>
              دریافت گزارش مستند
            </a>
          )}
          <p>
            کرایه وصول‌شده: {number(report.fees)} · مازاد انتقالی:{" "}
            {number(report.carry)} تومان
          </p>
          {report.rows.map((row) => (
            <details className="ticket" key={row.stall}>
              <summary>
                {names[row.stall]} · مانده {number(row.balance)} تومان
              </summary>
              <p>
                فروش {number(row.sales)} − واریز خالص {number(row.weekly)} −
                هزینه {number(row.charges)} = {number(row.balance)}
              </p>
              <small>
                واحد ارسال: {number(row.units)} · فاکتورها:{" "}
                {row.sources.join("، ") || "بدون سفارش"}
              </small>
              {row.detail.map((item) => (
                <p key={item.kind}>
                  {labels[item.kind]}: {number(item.cost)} تومان ·{" "}
                  {number(item.members)} عضو · {number(item.totalUnits)} واحد ·{" "}
                  <code>{item.expression}</code> ← {number(item.share)} تومان
                </p>
              ))}
            </details>
          ))}
        </article>
      ))}
      {!reports.length && !preview && (
        <div className="empty">صورت‌حساب قطعی برای این حساب ثبت نشده است.</div>
      )}
    </div>
  );
}
