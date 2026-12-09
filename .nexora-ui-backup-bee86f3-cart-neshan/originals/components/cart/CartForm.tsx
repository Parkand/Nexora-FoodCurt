"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Plus, Minus } from "lucide-react";
import { useBasket } from "../shared/BasketProvider";
import { number, post, msg } from "../shared/client";
import type { Actor, Settings } from "@/domain/types";
export default function CartForm({
  user,
  zones,
  demo,
  gateway,
}: {
  user: Actor | null;
  zones: Settings["zones"];
  demo: boolean;
  gateway: boolean;
}) {
  const basket = useBasket(),
    router = useRouter(),
    key = useRef(""),
    [delivery, mode] = useState(false),
    [zone, select] = useState(zones[0]?.name || ""),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false);
  const requestStorage="nx-request:"+(user?.id||"guest");
  useEffect(() => {
    key.current = sessionStorage.getItem(requestStorage) || crypto.randomUUID();
    sessionStorage.setItem(requestStorage, key.current);
  }, [requestStorage]);
  const fee = delivery ? zones.find((item) => item.name === zone)?.fee || 0 : 0;
  if (!basket.items.length)
    return (
      <div className="empty">
        <ShoppingBag />
        <h2>سبد شما هنوز خالی است</h2>
        <Link className="btn" href="/">
          انتخاب از منو
        </Link>
      </div>
    );
  return (
    <div className="split">
      <section className="panel">
        <h2>غذاهای انتخاب‌شده</h2>
        {basket.items.map(({ dish, qty }) => (
          <div className="cart-row" key={dish.id}>
            <img src={dish.image} alt="" />
            <div>
              <b>{dish.title}</b>
              <small>{number(dish.price)} تومان</small>
            </div>
            <div className="stepper">
              <button
                onClick={() => basket.update(dish, 1)}
                aria-label="افزایش"
              >
                <Plus size={15} />
              </button>
              {number(qty)}
              <button onClick={() => basket.update(dish, -1)} aria-label="کاهش">
                <Minus size={15} />
              </button>
            </div>
          </div>
        ))}
        <Link href="/">افزودن غذای دیگر ←</Link>
      </section>
      <form
        className="panel form"
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy) return;
          setBusy(true);
          error("");
          const values = Object.fromEntries(new FormData(event.currentTarget));
          try {
            const result = await post<{ code: string }>("checkout", {
              ...values,
              key: key.current,
              mode: delivery ? "delivery" : "pickup",
              zone,
              lines: basket.items.map((row) => ({
                id: row.dish.id,
                qty: row.qty,
              })),
            });
            sessionStorage.removeItem(requestStorage);
            basket.clear();
            router.push("/tracking?code=" + result.code);
          } catch (e) {
            error(msg(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>مشخصات سفارش</h2>
        <label>
          روش دریافت
          <select
            value={delivery ? "delivery" : "pickup"}
            onChange={(e) => mode(e.target.value === "delivery")}
          >
            <option value="pickup">حضوری از کانتر</option>
            <option value="delivery">ارسال با پیک</option>
          </select>
        </label>
        <label>
          نام تحویل‌گیرنده
          <input name="customer" required maxLength={80} />
        </label>
        <label>
          شماره همراه
          <input
            name="phone"
            required
            type="tel"
            defaultValue={user?.phone}
            readOnly={user?.role === "customer"}
          />
        </label>
        {delivery && (
          <>
            <label>
              منطقه
              <select value={zone} onChange={(e) => select(e.target.value)}>
                {zones.map((z) => (
                  <option key={z.name}>{z.name}</option>
                ))}
              </select>
            </label>
            <label>
              نشانی
              <textarea name="address" required minLength={6} />
            </label>
          </>
        )}
        <label>
          روش پرداخت
          <select name="method">
            <option value="transfer">کارت‌به‌کارت</option>
            {(demo || gateway) && (
              <option value="gateway">
                {demo ? "درگاه آزمایشی" : "درگاه بانکی"}
              </option>
            )}
            {delivery && <option value="terminal">کارت‌خوان پیک</option>}
          </select>
        </label>
        <div className="totals">
          <span>کرایه: {number(fee)}</span>
          <strong>جمع: {number(fee + basket.total)} تومان</strong>
        </div>
        {err && <p role="alert">{err}</p>}
        {user?.role === "customer" ? (
          <button className="btn" disabled={busy}>
            ارسال برای بررسی غرفه‌ها
          </button>
        ) : (
          <Link className="btn" href="/login?next=cart">
            ورود برای ثبت سفارش
          </Link>
        )}
      </form>
    </div>
  );
}
