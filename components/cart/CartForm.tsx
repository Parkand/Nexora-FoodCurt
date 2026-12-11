"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Plus, Minus, Store, Bike, CreditCard, Landmark, WalletCards, Bookmark, Copy, MapPin, Pencil } from "lucide-react";
import DeliveryMap from "./DeliveryMap";
import styles from "./CartForm.module.css";
import { useBasket } from "../shared/BasketProvider";
import { number, post, msg, toast } from "../shared/client";
import type { Actor, DeliveryPoint, Payment } from "@/domain/types";
import type {SavedAddress} from "@/server/customer-addresses";
import type {DeliveryQuote} from "@/server/delivery-quote";
export default function CartForm({
  user,
  demo,
  gateway,
  paymentConfig,
  transferCard,
  mapKey,
  canSearch,
  origin,
  kiosk = false,
}: {
  user: Actor | null;
  demo: boolean;
  gateway: boolean;
  kiosk?: boolean;
  paymentConfig: Record<Exclude<Payment, "terminal">, boolean>;
  transferCard: string;
  mapKey: string;
  canSearch: boolean;
  origin: DeliveryPoint | null;
}) {
  const basket = useBasket(),
    router = useRouter(),
    key = useRef(""),
    [delivery, mode] = useState(!kiosk),
    [busy, setBusy] = useState(false),
    [point, setPoint] = useState<DeliveryPoint | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [quote, setQuote] = useState<DeliveryQuote | null>(null),
    [quoting, setQuoting] = useState(false),
    [quoteError, setQuoteError] = useState(""),
    [address, setAddress] = useState(""),
    [selection, setPayment] = useState<Payment>();
  const [saved, setSaved] = useState<SavedAddress[] | null>(null);
  const [addressMode, setAddressMode] = useState<"saved" | "new">("saved");
  const [activeAddress, setActiveAddress] = useState("");
  const [addressLabel, setAddressLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const receiveDelivery = useRef(!kiosk);
  const menuHref = kiosk ? "/kiosk" : "/";
  const allowed = kiosk || user?.role === "customer";
  const [receipt, setReceipt] = useState<{code: string; trackingCode?: string; method: Payment; simulatedPaymentPaid?: true} | null>(null);
  const customerId = !kiosk && user?.role === "customer" ? user.id : null;
  const card = transferCard.replace(/[\s-]/g, "");
  const hasCard = /^\d{16}$/.test(card);
  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    post<SavedAddress[]>("customer-addresses", {op: "list"}).then(rows => {
      if (!alive) return;
      setSaved(rows);
      setAddressMode(rows.length ? "saved" : "new");
      if (rows.length === 1 && receiveDelivery.current) void confirmDestination(rows[0]);
    }).catch(() => {
      if (!alive) return;
      setSaved([]);
      setAddressMode("new");
      toast("دریافت آدرس‌های ذخیره‌شده ممکن نبود؛ می‌توانید آدرس جدید وارد کنید.",true);
    });
    return () => {alive = false;};
  }, [customerId]);
  const payments = [
    ...((demo || gateway) && paymentConfig.gateway ? [{ value: "gateway", label: demo ? "درگاه آزمایشی" : "درگاه بانکی", Icon: CreditCard }] as const : []),
    ...(paymentConfig.transfer && (hasCard || !allowed) ? [{ value: "transfer", label: "کارت‌به‌کارت", Icon: Landmark }] as const : []),
    ...(!delivery && paymentConfig.cashier ? [{ value: "cashier", label: "تسویه در کانتر تحویل", Icon: Store }] as const : []),
  ] as const;
  const payment = payments.find(option => option.value === selection)?.value ?? payments[0]?.value;
  const requestStorage="nx-request:"+(user?.id||"guest");
  useEffect(() => {
    if (kiosk) return;
    key.current = sessionStorage.getItem(requestStorage) || crypto.randomUUID();
    sessionStorage.setItem(requestStorage, key.current);
  }, [kiosk, requestStorage]);
  useEffect(() => {
    if (!receipt) return;
    const timer = window.setTimeout(() => router.replace(menuHref), 30000);
    return () => window.clearTimeout(timer);
  }, [receipt, router, menuHref]);
  const waiting = delivery && (!confirmed || !point || !quote);
  const fee = delivery ? quote?.fee ?? 0 : 0;
  const toRial = (toman: number) => Math.round(toman * 10);
  const payableRial = toRial(basket.total + fee);
  const addressRevision = useRef(0);
  const resolvedPoint = useRef("");
  const selectedPoint = useRef<DeliveryPoint | null>(null);
  const changePoint = useCallback((next: DeliveryPoint | null) => {
    const previous = selectedPoint.current;
    if (previous?.lat !== next?.lat || previous?.lng !== next?.lng) {
      resolvedPoint.current = "";
      setAddress("");
    }
    selectedPoint.current = next;
    setPoint(next);
  }, []);
  function editDestination() {setConfirmed(false); setQuote(null); setQuoteError("");}
  function switchAddress(next: "saved" | "new") {
    editDestination(); changePoint(null); setAddress(""); setActiveAddress("");
    setAddressLabel(""); setAddressMode(next);
    if (receiveDelivery.current && next === "saved" && saved?.length === 1) void confirmDestination(saved[0]);
  }
  async function copy(value: string, label: string) {
    try {await navigator.clipboard.writeText(value); toast(`${label} کپی شد.`);}
    catch {toast("کپی خودکار ممکن نیست؛ مقدار را دستی انتخاب و کپی کنید.",true);}
  }
  async function saveAddress() {
    if (!customerId || !point || !quote || !confirmed || saving || address.trim().length < 6 || !addressLabel.trim()) return;
    setSaving(true);
    try {
      setSaved(await post<SavedAddress[]>("customer-addresses", {op:"save", label:addressLabel, address, point}));
      toast("نشانی در آدرس‌های من ذخیره شد.");
    } catch (e) {toast(msg(e),true);}
    finally {setSaving(false);}
  }
  async function confirmDestination(previous?: SavedAddress) {
    const destination = previous?.point ?? point;
    if (!destination || quoting || !allowed) return;
    if (previous) {changePoint(previous.point); setAddress(previous.address); setActiveAddress(previous.id);}
    const revision = addressRevision.current;
    const pointKey = `${destination.lat},${destination.lng}`;
    setConfirmed(true); setQuoting(true); setQuote(null); setQuoteError("");
    try {
      const result = await post<DeliveryQuote>(kiosk ? "kiosk" : "delivery-quote", {action: "quote", destination});
      setQuote(result);
      if (!previous && result.address && resolvedPoint.current !== pointKey && addressRevision.current === revision) {
        setAddress(result.address);
        resolvedPoint.current = pointKey;
      }
      if (!previous && !result.address) toast("نشانی خودکار در دسترس نیست؛ نشانی را دستی بررسی یا وارد کنید.",true);
    }
    catch (e) {setQuoteError(msg(e)); toast(msg(e),true);}
    finally {setQuoting(false);}
  }
  if (receipt) return <section className="panel form">
    <h2>سفارش ثبت شد</h2>
    {receipt.trackingCode && <p>کد ۴ رقمی پیگیری: <strong dir="ltr">{receipt.trackingCode}</strong></p>}
    <p>شمارهٔ کامل فاکتور: <strong dir="ltr">{receipt.code}</strong></p>
    <p>{receipt.method === "cashier" ? "پس از آماده‌شدن سفارش، شمارهٔ کامل فاکتور را برای تسویهٔ نقدی یا با کارت‌خوان به کانتر تحویل نشان دهید." : receipt.simulatedPaymentPaid ? "پرداخت آزمایشی تأیید شد؛ مبلغی از حساب بانکی کسر نشده است. وضعیت تأیید غرفه‌ها را از بخش پیگیری سفارش ببینید." : receipt.method === "gateway" ? "با شمارهٔ همراه واردشده، در گوشی خود به بخش پیگیری سفارش سایت بروید. پس از تأیید غرفه‌ها می‌توانید از همان‌جا به درگاه بروید." : "پس از کارت‌به‌کارت مرجع پرداخت را به کارکنان اعلام کنید. وضعیت سفارش را با شمارهٔ همراه خود در سایت پیگیری کنید."}</p>
    <Link className="btn" href={menuHref} replace>پایان و بازگشت به منو</Link>
  </section>;
  if (!basket.items.length)
    return (
      <div className="empty">
        <ShoppingBag />
        <h2>سبد شما هنوز خالی است</h2>
        <Link className="btn" href={menuHref}>
          انتخاب از منو
        </Link>
      </div>
    );
  return (
    <div className={`${styles.cart} ${kiosk ? styles.kiosk : ""}`}>
      <aside id="cart-summary" className={`panel ${styles.summary}`} aria-label="خلاصه سفارش">
        <h2><ShoppingBag size={19} aria-hidden="true" /> خلاصه سفارش و اقلام</h2>
        {basket.items.map(({ dish, qty }) => (
          <div className="cart-row" key={dish.id}>
            <img src={dish.image} alt="" />
            <div>
              <b>{dish.title}</b>
              <small>{number(toRial(dish.price))} ریال</small>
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
        <Link href={menuHref}>افزودن غذای دیگر ←</Link>
        <dl className={styles.totals}>
          <div><dt>جمع غذاها</dt><dd>{number(toRial(basket.total))} ریال</dd></div>
          <div><dt>هزینهٔ ارسال</dt><dd>{quoting ? "در حال محاسبه…" : waiting ? "—" : `${number(toRial(fee))} ریال`}</dd></div>
          <div><dt>مبلغ نهایی</dt><dd>{waiting ? "—" : `${number(payableRial)} ریال`}</dd></div>
        </dl>
        {allowed ? (
          <button type="submit" form="cart-checkout" className="btn" disabled={busy || waiting || !payment}>{busy ? "در حال ارسال…" : "اقدام به سفارش"}</button>
        ) : (
          <Link className="btn" href="/login?next=cart">ورود برای اقدام به سفارش</Link>
        )}
      </aside>
      <form
        id="cart-checkout"
        className={`panel form ${styles.details}`}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !allowed || waiting || !payment) return;
          if (kiosk && !key.current) key.current = Array.from(crypto.getRandomValues(new Uint8Array(16)), v => v.toString(16).padStart(2, "0")).join("");
          if (!key.current) return;
          setBusy(true);
          const values = new FormData(event.currentTarget);
          try {
            const result = await post<{ code: string; trackingCode?: string; simulatedPaymentPaid?: true }>(kiosk ? "kiosk" : "checkout", {
              ...(kiosk ? {action: "checkout", total: basket.total + fee} : {}),
              customer: values.get("customer"),
              phone: values.get("phone"),
              address: delivery ? address : "",
              method: payment,
              key: key.current,
              mode: delivery ? "delivery" : "pickup",
              ...(delivery && point && quote ? {deliveryPoint: point, expectedFee: quote.fee} : {}),
              lines: basket.items.map((row) => ({
                id: row.dish.id,
                qty: row.qty,
              })),
            });
            basket.clear();
            if (kiosk) {
              key.current = "";
              setReceipt({code: result.code, trackingCode: result.trackingCode, method: payment, simulatedPaymentPaid: result.simulatedPaymentPaid});
            } else {
              sessionStorage.removeItem(requestStorage);
              if (result.simulatedPaymentPaid) toast("سفارش ثبت شد و پرداخت آزمایشی موفق بود؛ مبلغی از حساب بانکی کسر نشد.");
              router.push("/tracking?code=" + result.code);
            }
          } catch (e) {
            toast(msg(e),true);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>مشخصات سفارش</h2>
        <a href="#cart-summary">مشاهده و ویرایش اقلام سفارش</a>
        <fieldset className={styles.group} disabled={busy || quoting || saving}>
          <legend>روش دریافت</legend>
          <div className={styles.options}>
            <label className={styles.option}><input type="radio" name="receive" checked={delivery} onChange={() => {receiveDelivery.current = true; mode(true); if (addressMode === "saved" && saved?.length === 1) void confirmDestination(saved[0]);}} /><Bike size={19} /> ارسال با پیک</label>
            <label className={styles.option}><input type="radio" name="receive" checked={!delivery} onChange={() => {receiveDelivery.current = false; mode(false); switchAddress(saved?.length ? "saved" : "new");}} /><Store size={19} /> دریافت حضوری</label>
          </div>
        </fieldset>
        <div className={styles.contact}>
        <label>
          نام تحویل‌گیرنده
          <input name="customer" required maxLength={80} autoComplete={kiosk ? "off" : "name"} />
        </label>
        <label>
          شماره همراه
          <input
            name="phone"
            required
            type="tel"
            defaultValue={user?.phone}
              autoComplete="off"
              maxLength={24}
              readOnly={user?.role === "customer"}
          />
        </label>
        </div>
        {delivery && (
          <fieldset className={styles.group}>
            <legend><MapPin size={17} aria-hidden="true" /> آدرس تحویل</legend>
            {customerId && saved === null ? <p role="status">در حال دریافت آدرس‌های من…</p> : <>
            {!!saved?.length && <div className={styles.options}>
              <button className={styles.option} type="button" aria-pressed={addressMode === "saved"} style={addressMode === "saved" ? {borderColor:"#861c36",background:"#fff2f4"} : undefined} disabled={busy || quoting || saving} onClick={() => {if (addressMode !== "saved") switchAddress("saved");}}><Bookmark size={17} /> آدرس‌های من</button>
              <button className={styles.option} type="button" aria-pressed={addressMode === "new"} style={addressMode === "new" ? {borderColor:"#861c36",background:"#fff2f4"} : undefined} disabled={busy || quoting || saving} onClick={() => {if (addressMode !== "new") switchAddress("new");}}><Plus size={17} /> آدرس جدید</button>
            </div>}
            {customerId && addressMode === "saved" ? <>
              <fieldset className={styles.group} disabled={busy || quoting}>
                <legend>{saved?.length === 1 ? "آدرس ذخیره‌شده" : "یکی از آدرس‌های ذخیره‌شده را انتخاب کنید"}</legend>
                {saved?.map(row => <label key={row.id} className={styles.option}>
                  <input type="radio" name="saved-address" checked={activeAddress === row.id} onChange={() => void confirmDestination(row)} />
                  <span><strong>{row.label}</strong><br />{row.address}</span>
                </label>)}
              </fieldset>
              {quoting && <p role="status">در حال محاسبهٔ کرایه…</p>}
              {quoteError && saved?.some(row => row.id === activeAddress) && <button type="button" disabled={busy || quoting} onClick={() => {const row = saved?.find(item => item.id === activeAddress); if (row) void confirmDestination(row);}}>تلاش دوباره</button>}
            </> : <>
            <DeliveryMap apiKey={mapKey} origin={origin} canSearch={canSearch} point={point} setPoint={changePoint} setAddress={setAddress} locked={confirmed || busy} />
            <div style={{display:"flex",alignItems:"center",gap:".5rem",flexWrap:"wrap"}}>
              {quote && <span>مسافت مسیر پیک: {number(quote.meters / 1000)} کیلومتر</span>}
              {quoting && <span role="status">در حال محاسبه…</span>}
              <div style={{marginLeft:0,marginRight:"auto",display:"flex",gap:".5rem",alignItems:"center"}}>
                <button className="btn" type="button" disabled={busy || quoting || !point || !allowed || !!quote} onClick={() => void confirmDestination()}>{quote ? "مقصد تأیید شد" : "تأیید مقصد"}</button>
                {confirmed && <button type="button" aria-label="ویرایش مقصد" title="ویرایش مقصد" disabled={busy || quoting || saving} onClick={editDestination} style={{display:"grid",placeItems:"center",width:44,height:44,padding:0,background:"none",border:0,cursor:"pointer"}}><Pencil size={19} /></button>}
              </div>
            </div>
            <label>
              نشانی و جزئیات تحویل
              <textarea name="address" required minLength={6} maxLength={500} readOnly={busy || saving} placeholder="نشانی، پلاک، طبقه و واحد" value={address} onChange={e => {addressRevision.current++; setAddress(e.target.value);}} />
            </label>
          {customerId && confirmed && quote && <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) auto",gap:".45rem",alignItems:"end"}}>
            <label>عنوان برای ذخیرهٔ اختیاری<input value={addressLabel} disabled={busy || saving} maxLength={40} placeholder="مثلاً خانه یا محل کار" onChange={e => setAddressLabel(e.target.value)} /></label>
            <button type="button" aria-label="ذخیره در آدرس‌های من" title="ذخیره در آدرس‌های من" aria-busy={saving} disabled={busy || saving || !addressLabel.trim() || address.trim().length < 6} onClick={() => void saveAddress()} style={{display:"grid",placeItems:"center",width:44,height:44,padding:0,background:"none",border:0,cursor:"pointer"}}><Bookmark size={20} /></button>
          </div>}
          </>}
          </>}
          </fieldset>
        )}
        <fieldset className={styles.group} disabled={busy}>
          <legend><WalletCards size={17} aria-hidden="true" /> روش پرداخت</legend>
          <p role="status">مبلغ قابل پرداخت{delivery ? " با هزینهٔ ارسال" : ""}: {waiting ? (quoting ? "در حال محاسبهٔ کرایه…" : quoteError ? "کرایه محاسبه نشد؛ دوباره تلاش کنید" : "پس از انتخاب آدرس ذخیره‌شده یا تأیید مقصد جدید مشخص می‌شود") : <strong>{number(payableRial)} ریال</strong>}</p>
          <div className={styles.options}>
            {!payments.length && <p>روش پرداخت فعالی برای این نوع تحویل وجود ندارد.</p>}
            {payments.map(({value, label, Icon}) => <label key={value} className={styles.option}><input type="radio" name="method" value={value} checked={payment === value} onChange={() => {setPayment(value); if (value === "transfer" && !hasCard) toast("شماره کارت مقصد هنوز تنظیم نشده است.",true);}} required /><Icon size={19} /> {label}</label>)}
          </div>
          {payment === "transfer" && <div style={{display:"grid",gap:".65rem",marginBlockStart:".75rem"}}>
            {hasCard ? <div aria-label="کارت مقصد" style={{display:"grid",gap:".65rem",background:"linear-gradient(135deg,#841c37,#481326)",borderRadius:"1rem",padding:"1rem",color:"white"}}>
              <span style={{display:"flex",alignItems:"center",gap:".45rem"}}><Landmark size={20} aria-hidden="true" /> کارت مقصد فودکورت</span>
              <p dir="ltr" style={{margin:0,textAlign:"center",fontSize:"clamp(1rem, 4vw, 1.3rem)",letterSpacing:".04em",fontVariantNumeric:"tabular-nums"}}>{card.match(/.{4}/g)?.join(" ")}</p>
            </div> : null}
            <div className={styles.options}>
              {hasCard && <button type="button" className={styles.option} onClick={() => void copy(card, "شمارهٔ کارت")}><Copy size={17} /> کپی شماره کارت</button>}
              <button type="button" className={styles.option} disabled={waiting || !hasCard} onClick={() => void copy(String(payableRial), "مبلغ به ریال")}><Copy size={17} /> کپی مبلغ نهایی (ریال)</button>
            </div>
          </div>}
        </fieldset>
      </form>
    </div>
  );
}
