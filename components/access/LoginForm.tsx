"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { actors } from "@/domain/demo";
import { post, msg } from "../shared/client";
export default function LoginForm({
  demo,
  next,
}: {
  demo: boolean;
  next: string;
}) {
  const router = useRouter(),
    [staff, setStaff] = useState(false),
    [sent, setSent] = useState(false),
    [feedback, show] = useState(""),
    [busy, working] = useState(false);
  return (
    <form
      className="panel form narrow"
      onSubmit={async (event) => {
        event.preventDefault();
        working(true);
        const values = Object.fromEntries(new FormData(event.currentTarget));
        try {
          if (staff) await post("login", values);
          else {
            const res = await post("otp", values);
            if (!res.verified) {
              setSent(true);
              show(String(res.message));
              return;
            }
          }
          router.replace(
            "/" +
              (next === "cart"
                ? "cart"
                : next === "tracking"
                  ? "tracking"
                  : "workspace"),
          );
          router.refresh();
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
              show("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {staff ? (
        <>
          {demo ? (
            <label>
              نقش آزمایشی
              <select name="id">
                {actors.map((a) => (
                  <option value={a.id} key={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <>
              <label>
                شناسه کاربری
                <input name="id" required />
              </label>
              <label>
                رمز عبور
                <input name="password" type="password" required />
              </label>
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
        {staff ? "ورود به پنل" : sent ? "تأیید و ورود" : "دریافت کد تأیید"}
      </button>
      {feedback && <p role="status">{feedback}</p>}
      {demo && (
        <small>محیط محلی آزمایشی · تراکنش بانکی واقعی انجام نمی‌شود.</small>
      )}
    </form>
  );
}
