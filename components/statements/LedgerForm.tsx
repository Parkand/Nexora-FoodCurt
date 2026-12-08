"use client";
import StallPicker from "@/components/stalls/StallPicker";
import {SolarDay} from "../shared/SolarField";
import ActionForm from "../shared/ActionForm";
import { post } from "../shared/client";
export default function LedgerForm({
  stalls,
}: {
  stalls: import("../stalls/StallPicker").StallOption[];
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
        <fieldset><legend>غرفه دریافت‌کننده</legend><StallPicker options={stalls} name="stall"/></fieldset>
        <div className="field-grid">
          <label>از تاریخ (شمسی)<SolarDay name="fromDate" initial={new Date(Date.now()-6*86400000).toISOString().slice(0,10)}/></label>
          <label>تا تاریخ (شمسی)<SolarDay name="toDate" initial={new Date().toISOString().slice(0,10)}/></label>
          <label>
            مبلغ (تومان)
            <input type="number" name="amount" required />
          </label>
        </div>
        <small>این سند به دوره مالی تاریخ پایان منظور می‌شود.</small><label>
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
