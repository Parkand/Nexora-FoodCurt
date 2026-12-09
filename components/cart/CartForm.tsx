"use client";
import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Plus, Minus, Store, Bike, CreditCard, Landmark, WalletCards } from "lucide-react";
import DeliveryMap from "./DeliveryMap";
import styles from "./CartForm.module.css";
import { useBasket } from "../shared/BasketProvider";
import { number, post, msg } from "../shared/client";
import type { Actor, DeliveryPoint, Payment, Settings } from "@/domain/types";
export default function CartForm({
  user,
  zones,
  demo,
  gateway,
  mapKey,
  canSearch,
}: {
  user: Actor | null;
  zones: Settings["zones"];
  demo: boolean;
  gateway: boolean;
  mapKey: string;
  canSearch: boolean;
}) {
  const basket = useBasket(),
    router = useRouter(),
    key = useRef(""),
    [delivery, mode] = useState(false),
    [zone, select] = useState(zones[0]?.name || ""),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [point, setPoint] = useState<DeliveryPoint | null>(null),
    [address, setAddress] = useState(""),
    [payment, setPayment] = useState<Payment>(demo || gateway ? "gateway" : "transfer");
  const defaultPayment = demo || gateway ? "gateway" : "transfer";
  const payments = [
    ...((demo || gateway) ? [{ value: "gateway", label: demo ? "درگاه آزمایشی" : "درگاه بانکی", Icon: CreditCard }] as const : []),
    { value: "transfer", label: "کارت‌به‌کارت", Icon: Landmark },
    ...(delivery ? [{ value: "terminal", label: "کارت‌خوان پیک", Icon: WalletCards }] as const : []),
  ] as const;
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
    <div className={`split ${styles.cart}`}>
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
          if (busy || !key.current || (delivery && !zone)) return;
          setBusy(true);
          error("");
          const values = new FormData(event.currentTarget);
          try {
            const result = await post<{ code: string }>("checkout", {
              customer: values.get("customer"),
              phone: values.get("phone"),
              address: delivery ? address : "",
              method: payment,
              key: key.current,
              mode: delivery ? "delivery" : "pickup",
              zone: delivery ? zone : "",
              ...(delivery && point ? {deliveryPoint: point} : {}),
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
        <fieldset className={styles.group}>
          <legend>روش دریافت</legend>
          <div className={styles.options}>
            <label className={styles.option}><input type="radio" name="receive" checked={!delivery} onChange={() => {mode(false); setPoint(null); if (payment === "terminal") setPayment(defaultPayment);}} /><Store size={19} /> حضوری از کانتر</label>
            <label className={styles.option}><input type="radio" name="receive" checked={delivery} onChange={() => mode(true)} /><Bike size={19} /> ارسال با پیک</label>
          </div>
        </fieldset>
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
            <fieldset className={styles.group}>
              <legend>منطقهٔ ارسال</legend>
              <div className={styles.options}>
                {zones.map((z) => <label key={z.name} className={styles.option}><input type="radio" name="delivery-zone" checked={zone === z.name} onChange={() => select(z.name)} /><span>{z.name}<small>{number(z.fee)} تومان</small></span></label>)}
              </div>
              {!zones.length && <p>منطقه‌ای برای ارسال فعال نیست. دریافت حضوری را انتخاب کنید.</p>}
            </fieldset>
            <DeliveryMap apiKey={mapKey} canSearch={canSearch} point={point} setPoint={setPoint} setAddress={setAddress} />
            <label>
              نشانی و جزئیات تحویل
              <textarea name="address" required minLength={6} value={address} onChange={e => setAddress(e.target.value)} />
            </label>
          </>
        )}
        <fieldset className={styles.group}>
          <legend>روش پرداخت</legend>
          <div className={styles.options}>
            {payments.map(({value, label, Icon}) => <label key={value} className={styles.option}><input type="radio" name="method" value={value} checked={payment === value} onChange={() => setPayment(value)} required /><Icon size={19} /> {label}</label>)}
          </div>
        </fieldset>
        <div className="totals">
          <span>کرایه: {number(fee)}</span>
          <strong>جمع: {number(fee + basket.total)} تومان</strong>
        </div>
        {err && <p role="alert">{err}</p>}
        {user?.role === "customer" ? (
          <button className="btn" disabled={busy || (delivery && !zone)}>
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
