"use client";
import { useState } from "react";
import type { Actor, Stall, Settings } from "@/domain/types";
import ActionForm from "../shared/ActionForm";
import { post, number } from "../shared/client";
export default function AdminForm({
  user,
  stalls,
  staff,
  settings,
}: {
  user: Actor;
  stalls: Stall[];
  staff: Actor[];
  settings: Settings;
}) {
  const [action, set] = useState("rate"),
    [id, pick] = useState(stalls[0]?.id || "");
  const stall = stalls.find((item) => item.id === id);
  return (
    <div className="split">
      <ActionForm
        label="ثبت تصمیم مستند"
        submit={(form) =>
          post("manage", {
            ...Object.fromEntries(form),
            action,
            id,
            call: form.has("call"),
            delivery: form.has("delivery"),
          })
        }
      >
        <h2>پرونده غرفه</h2>
        <label>
          غرفه
          <select value={id} onChange={(e) => pick(e.target.value)}>
            {stalls.map((item) => (
              <option value={item.id} key={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          تصمیم
          <select value={action} onChange={(e) => set(e.target.value)}>
            <option value="rate">امتیاز انسانی</option>
            <option value="suspend">تعلیق زمان‌دار</option>
            <option value="pardon">بخشش و بازگشایی</option>
            {user.role === "manager" && (
              <option value="member">عضویت و تماس</option>
            )}
          </select>
        </label>
        {action === "rate" && (
          <>
            <label>
              امتیاز
              <select name="score">
                {[1, 2, 3, 4, 5].map((score) => (
                  <option key={score} value={score}>
                    {number(score)} ستاره
                  </option>
                ))}
              </select>
            </label>
            <label>
              زیان مستند (تومان)
              <input type="number" name="loss" min="0" defaultValue="0" />
            </label>
          </>
        )}
        {action === "suspend" && (
          <label>
            مدت تعلیق (ساعت)
            <input type="number" name="hours" min=".1" step=".1" required />
          </label>
        )}
        {action === "member" && (
          <>
            <label>
              موبایل مسئول
              <input name="phone" type="tel" defaultValue={stall?.phone} />
            </label>
            <span>
              <input type="checkbox" name="call" /> عضو کال‌سنتر
            </span>
            <span>
              <input type="checkbox" name="delivery" /> عضو ارسال
            </span>
          </>
        )}
        <label>
          علت، شماره فیش و مرجع مستندات
          <textarea name="reason" required />
        </label>
      </ActionForm>
      <div className="stack">
        <ActionForm
          label="رفع محدودیت پیش‌پرداخت"
          submit={(form) =>
            post("manage", {
              action: "restriction",
              id: form.get("phone"),
              reason: form.get("reason"),
              enabled: false,
            })
          }
        >
          <h2>پرونده مشتری</h2>
          <label>
            شماره مشتری
            <input type="tel" name="phone" required />
          </label>
          <label>
            دلیل رفع محدودیت
            <input name="reason" required />
          </label>
        </ActionForm>
        <section className="panel">
          <h2>سابقه {stall?.name}</h2>
          <p>
            {stall?.until && Date.parse(stall.until) > Date.now()
              ? "تعلیق تا " + new Date(stall.until).toLocaleString("fa-IR")
              : "سفارش‌گیری فعال"}
          </p>
          {stall?.notes
            .slice()
            .reverse()
            .map((note, index) => (
              <p key={index}>
                <b>{note.by}</b> · {note.reason}{" "}
                {note.score && " · " + number(note.score) + " ستاره"}
                {note.score && note.score < settings.threshold
                  ? " · نیازمند بررسی"
                  : ""}
              </p>
            ))}
        </section>
        {user.role === "manager" && (
          <ActionForm
            label="ذخیره مجوز"
            submit={(form) =>
              post("manage", {
                action: "delegate",
                id: form.get("id"),
                enabled: form.has("enabled"),
              })
            }
          >
            <h2>اختیار تصمیم نهایی</h2>
            <select name="id">
              {staff
                .filter((member) => member.role === "operations")
                .map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name} · {member.decide ? "مجاز" : "عادی"}
                  </option>
                ))}
            </select>
            <span>
              <input type="checkbox" name="enabled" /> اعطای مجوز
            </span>
          </ActionForm>
        )}
        {user.role === "manager" && (
          <ActionForm
            label="ذخیره تنظیمات"
            submit={(form) =>
              post("manage", {
                action: "settings",
                value: {
                  ...settings,
                  ...Object.fromEntries(
                    ["seconds", "tries", "sms", "threshold", "capacity"].map(
                      (key) => [key, Number(form.get(key))],
                    ),
                  ),
                },
              })
            }
          >
            <h2>تنظیمات عملیات</h2>
            {(
              [
                ["seconds", "فاصله هشدار (ثانیه)"],
                ["tries", "تعداد هشدار"],
                ["sms", "سقف پیامک"],
                ["threshold", "آستانه بررسی امتیاز"],
                ["capacity", "ظرفیت پیک"],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  name={key}
                  type="number"
                  required
                  defaultValue={settings[key]}
                />
              </label>
            ))}
          </ActionForm>
        )}
      </div>
    </div>
  );
}
