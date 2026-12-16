"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleNames, type DemoAccountOption } from "@/domain/test-accounts";
import DemoAccountOptions from "../shared/DemoAccountOptions";
import { post, msg } from "../shared/client";

import { staffLoginRoles } from "@/domain/access";

type Method = "password" | "otp" | "demo";

export default function LoginForm({
  accounts,
  demo,
  next,
}: {
  accounts: DemoAccountOption[];
  demo: boolean;
  next: string;
}) {
  const router = useRouter(),
    [staff, setStaff] = useState(false),
    [method, setMethod] = useState<Method>(accounts.length ? "demo" : "password"),
    [sent, setSent] = useState(false),
    [feedback, show] = useState(""),
    [busy, working] = useState(false);
  const staffOtp = staff && method === "otp";
  const go = (target: string) => {
    router.replace(target);
    router.refresh();
  };
  return (
    <form
      className="panel form narrow"
      onSubmit={async (event) => {
        event.preventDefault();
        working(true);
        const values = Object.fromEntries(
          new FormData(event.currentTarget),
        ) as Record<string, string>;
        try {
          if (staff && method === "demo") {
            const result = await post<{ path: string }>("demo-login", { id: values.id });
            window.location.replace(result.path);
          } else if (staff && method === "password") {
            const result = await post<{ role: string }>("login", values);
            go(result.role === "pos-cashier" ? "/stall-pos" : "/workspace");
          } else {
            const res = await post<{
              verified?: boolean;
              message?: string;
              next?: string;
            }>(
              "otp",
              staffOtp
                ? {
                    phone: values.phone,
                    code: values.code,
                    scope: "staff",
                    role: values.role,
                  }
                : { phone: values.phone, code: values.code },
            );
            if (!res.verified) {
              setSent(true);
              show(String(res.message));
              return;
            }
            if (staffOtp) go(res.next || "/workspace");
            else
              go(
                next === "cart"
                  ? "/cart"
                  : next === "tracking"
                    ? "/tracking"
                    : "/workspace",
              );
          }
        } catch (e) {
          show(msg(e));
        } finally {
          working(false);
        }
      }}
    >
      <div className="tabs">
        {["مشتری", "همکاران"].map((label, index) => (
          <button
            type="button"
            className={staff === !!index ? "selected" : ""}
            key={label}
            onClick={() => {
              setStaff(!!index);
              setSent(false);
              show("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {staff ? (
        <>
          <div className="row" role="group" aria-label="روش ورود همکار">
            {accounts.length > 0 && (
              <button type="button" className="action" aria-pressed={method === "demo"} onClick={() => {
                setMethod("demo");
                setSent(false);
                show("");
              }}>
                حساب آزمایشی
              </button>
            )}
            <button
              type="button"
              className="action"
              aria-pressed={method === "password"}
              onClick={() => {
                setMethod("password");
                setSent(false);
                show("");
              }}
            >
              شناسه و رمز عبور
            </button>
            <button
              type="button"
              className="action"
              aria-pressed={method === "otp"}
              onClick={() => {
                setMethod("otp");
                setSent(false);
                show("");
              }}
            >
              موبایل و کد تأیید
            </button>
          </div>
          {method === "demo" ? (
            <label>
              حساب آزمایشی همکار
              <select name="id" defaultValue="" required>
                <option value="" disabled>انتخاب حساب…</option>
                <DemoAccountOptions accounts={accounts} />
              </select>
            </label>
          ) : method === "password" ? (
            <>
              <label>
                شناسه کاربری
                <input name="id" autoComplete="username" required />
              </label>
              <label>
                رمز عبور
                <input name="password" type="password" autoComplete="current-password" required />
              </label>
            </>
          ) : (
            <>
              <p>
                ابتدا نقش را انتخاب کنید؛ کد فقط برای همان شماره و نقش معتبر
                است.
              </p>
              <label>
                نقش همکار
                <select name="role" required defaultValue="manager">
                  {staffLoginRoles.map((role) => (
                    <option value={role} key={role}>
                      {roleNames[role]}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                شماره همراه
                <input
                  name="phone"
                  type="tel"
                  required
                  placeholder="۰۹۱۲…"
                  autoComplete="tel"
                />
              </label>
              {sent && (
                <label>
                  کد تأیید
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    required
                  />
                </label>
              )}
            </>
          )}
        </>
      ) : (
        <>
          <label>
            شماره همراه
            <input name="phone" type="tel" required placeholder="۰۹۱۲…" />
          </label>
          {sent && (
            <label>
              کد تأیید
              <input name="code" inputMode="numeric" required />
            </label>
          )}
        </>
      )}
      <button className="btn" disabled={busy}>
        {staff
          ? method !== "otp"
            ? "ورود به پنل"
            : sent
              ? "تأیید و ورود"
              : "دریافت کد تأیید"
          : sent
            ? "تأیید و ورود"
            : "دریافت کد تأیید"}
      </button>
      {feedback && <p role="status">{feedback}</p>}
      {demo && (
        <small>محیط محلی آزمایشی · تراکنش بانکی واقعی انجام نمی‌شود.</small>
      )}
    </form>
  );
}
