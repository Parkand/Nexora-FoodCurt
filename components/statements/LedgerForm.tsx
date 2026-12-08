"use client";
import {SolarPeriod} from "../shared/SolarField";import {periodLabel} from "@/domain/calendar";
import ActionForm from "../shared/ActionForm";
import { post } from "../shared/client";
export default function LedgerForm({
  names,
}: {
  names: Record<string, string>;
}) {
  return (
    <details className="panel">
      <summary>ثبت واریز هفتگی یا سند اصلاحی</summary>
      <ActionForm
        label="ثبت سند واقعی"
        submit={(form) =>
          post("ledger", {
            ...Object.fromEntries(form),
            amount: Number(form.get("amount")),
          })
        }
      >
        <label>
          نوع سند
          <select name="type">
            <option value="payout">واریز خالص به غرفه</option>
            <option value="adjustment">اصلاح فروش با مرجع</option>
          </select>
        </label>
        <div className="field-grid">
          <label>
            غرفه
            <select name="stall">
              {Object.entries(names).map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            ماه فروش منتسب
            <SolarPeriod name="month" />
          </label>
          <label>
            مبلغ (تومان)
            <input type="number" name="amount" required />
          </label>
        </div>
        <label>
          شناسه واریز یا سند
          <input required name="reference" />
        </label>
        <label>
          شرح و مرجع اصلاح
          <textarea name="reason" required />
        </label>
      </ActionForm>
    </details>
  );
}
