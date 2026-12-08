"use client";
import {SolarPeriod} from "../shared/SolarField";import {periodLabel} from "@/domain/calendar";
import { useState } from "react";
import type { Actor, Formula } from "@/domain/types";
import { allocate } from "@/domain/formulas";
import ActionForm from "../shared/ActionForm";
import { post, msg, labels, number } from "../shared/client";
const equal = "cost / members",
  weighted = "cost * units / totalUnits";
export default function FormulaForm({
  user,
  stalls,
  formulas,
}: {
  user: Actor;
  stalls: { id: string; name: string }[];
  formulas: Formula[];
}) {
  const [expr, set] = useState(weighted),
    [cost, amount] = useState(1000000),
    [units, assign] = useState<Record<string, number>>(
      Object.fromEntries(stalls.map((s) => [s.id, 1])),
    ),
    [members, pick] = useState(stalls.map((s) => s.id));
  let preview: Record<string, number> = {},
    error = "";
  try {
    preview = allocate(
      cost,
      Object.fromEntries(members.map((id) => [id, units[id]])),
      expr,
    );
  } catch (e) {
    error = msg(e);
  }
  return (
    <div className="split">
      <ActionForm
        label="ذخیره پیش‌نویس"
        submit={(form) =>
          post("formula", {
            ...Object.fromEntries(form),
            members,
            expression: expr,
          })
        }
      >
        <h2>تعریف روش محاسبه</h2>
        <label>
          نام نسخه
          <input name="name" required />
        </label>
        <div className="field-grid">
          <label>
            نوع هزینه
            <select name="kind">
              <option value="variable">متغیر ارسال</option>
              <option value="cashier">صندوق‌دار</option>
              <option value="standby">آماده‌باش پیک</option>
            </select>
          </label>
          <label>
            از ماه مالی (نمایش شمسی)
            <SolarPeriod name="from" />
          </label>
        </div>
        <label>
          توضیح روش برای غرفه‌دار
          <textarea
            name="description"
            required
            placeholder="توضیح دهید کدام مبلغ و بر چه مبنایی تقسیم می‌شود."
          />
        </label>
        <label>
          الگوی اولیه
          <select onChange={(e) => set(e.target.value)} defaultValue={weighted}>
            <option value={weighted}>B · متناسب با سفارش</option>
            <option value={equal}>A · مساوی</option>
            <option value="">C · سفارشی</option>
          </select>
        </label>
        <label>
          عبارت ریاضی
          <input
            dir="ltr"
            value={expr}
            required
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <small>
          cost: هزینه · members: تعداد اعضا · units: واحد غرفه · totalUnits: کل
          واحدها
        </small>
        <fieldset>
          <legend>غرفه‌های مشمول</legend>
          {stalls.map((stall) => (
            <span key={stall.id}>
              <input
                style={{ width: "auto" }}
                type="checkbox"
                checked={members.includes(stall.id)}
                onChange={(e) =>
                  pick(
                    e.target.checked
                      ? [...members, stall.id]
                      : members.filter((id) => id !== stall.id),
                  )
                }
              />{" "}
              {stall.name}　
            </span>
          ))}
        </fieldset>
      </ActionForm>
      <section className="panel form">
        <h2>آزمایش و مقایسه</h2>
        <label>
          هزینه آزمایشی (تومان)
          <input
            type="number"
            min="0"
            value={cost}
            onChange={(e) => amount(Number(e.target.value))}
          />
        </label>
        <div className="table-box">
          <table>
            <thead>
              <tr>
                <th>غرفه</th>
                <th>واحد ارسال</th>
                <th>مساوی</th>
                <th>فرمول شما</th>
              </tr>
            </thead>
            <tbody>
              {stalls
                .filter((stall) => members.includes(stall.id))
                .map((stall) => (
                  <tr key={stall.id}>
                    <td>{stall.name}</td>
                    <td>
                      <input
                        aria-label={"واحد " + stall.name}
                        type="number"
                        min="0"
                        step="any"
                        value={units[stall.id]}
                        onChange={(e) =>
                          assign({
                            ...units,
                            [stall.id]: Math.max(0, Number(e.target.value)),
                          })
                        }
                      />
                    </td>
                    <td>{number(cost / members.length)}</td>
                    <td>{number(preview[stall.id] || 0)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
      <div className="stack">
        {formulas.map((f) => (
          <ActionForm
            key={f.id}
            label={
              f.status === "draft" && user.role === "manager"
                ? "تأیید و اعلام به غرفه‌ها"
                : "نمایش نسخه"
            }
            submit={async () => {
              if (f.status === "draft" && user.role === "manager")
                await post("formula", { id: f.id, approve: true });
              else return;
            }}
          >
            <b>
              {f.name} · {labels[f.status]}
            </b>
            <code>{f.expression}</code>
            <small>
              {periodLabel(f.from)} · {f.approvedBy || f.author}
            </small>
          </ActionForm>
        ))}
      </div>
    </div>
  );
}
