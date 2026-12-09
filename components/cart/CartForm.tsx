"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag, Plus, Minus, Store, Bike, CreditCard, Landmark, WalletCards, Bookmark, Copy, MapPin } from "lucide-react";
import DeliveryMap from "./DeliveryMap";
import styles from "./CartForm.module.css";
import { useBasket } from "../shared/BasketProvider";
import { number, post, msg } from "../shared/client";
import type { Actor, DeliveryPoint, Payment } from "@/domain/types";
import type {SavedAddress} from "@/server/customer-addresses";
import type {DeliveryQuote} from "@/server/delivery-quote";
export default function CartForm({
  user,
  demo,
  gateway,
  transferCard,
  mapKey,
  canSearch,
  origin,
}: {
  user: Actor | null;
  demo: boolean;
  gateway: boolean;
  transferCard: string;
  mapKey: string;
  canSearch: boolean;
  origin: DeliveryPoint | null;
}) {
  const basket = useBasket(),
    router = useRouter(),
    key = useRef(""),
    [delivery, mode] = useState(true),
    [err, error] = useState(""),
    [busy, setBusy] = useState(false),
    [point, setPoint] = useState<DeliveryPoint | null>(null),
    [confirmed, setConfirmed] = useState(false),
    [quote, setQuote] = useState<DeliveryQuote | null>(null),
    [quoting, setQuoting] = useState(false),
    [quoteError, setQuoteError] = useState(""),
    [address, setAddress] = useState(""),
    [payment, setPayment] = useState<Payment>(demo || gateway ? "gateway" : "transfer");
  const [saved, setSaved] = useState<SavedAddress[] | null>(null);
  const [addressMode, setAddressMode] = useState<"saved" | "new">("saved");
  const [activeAddress, setActiveAddress] = useState("");
  const [addressLabel, setAddressLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [addressNote, setAddressNote] = useState("");
  const [copyNote, setCopyNote] = useState("");
  const customerId = user?.role === "customer" ? user.id : null;
  const card = transferCard.replace(/[\s-]/g, "");
  const hasCard = /^\d{16}$/.test(card);
  useEffect(() => {
    if (!customerId) return;
    let alive = true;
    post<SavedAddress[]>("customer-addresses", {op: "list"}).then(rows => {
      if (!alive) return;
      setSaved(rows);
      setAddressMode(rows.length ? "saved" : "new");
    }).catch(() => {
      if (!alive) return;
      setSaved([]);
      setAddressMode("new");
      setAddressNote("دریافت آدرس‌های ذخیره‌شده ممکن نبود؛ می‌توانید آدرس جدید وارد کنید.");
    });
    return () => {alive = false;};
  }, [customerId]);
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
  const waiting = delivery && (!confirmed || !point || !quote);
  const fee = delivery ? quote?.fee ?? 0 : 0;
  const payable = basket.total + fee;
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
    setAddressNote(""); setAddressLabel(""); setAddressMode(next);
  }
  async function copy(value: string, label: string) {
    try {await navigator.clipboard.writeText(value); setCopyNote(`${label} کپی شد.`);}
    catch {setCopyNote("کپی خودکار ممکن نیست؛ مقدار را دستی انتخاب و کپی کنید.");}
  }
  async function saveAddress() {
    if (!customerId || !point || !quote || !confirmed || saving || address.trim().length < 6 || !addressLabel.trim()) return;
    setSaving(true); setAddressNote("");
    try {
      setSaved(await post<SavedAddress[]>("customer-addresses", {op:"save", label:addressLabel, address, point}));
      setAddressNote("نشانی در آدرس‌های من ذخیره شد.");
    } catch (e) {setAddressNote(msg(e));}
    finally {setSaving(false);}
  }
  async function confirmDestination(previous?: SavedAddress) {
    const destination = previous?.point ?? point;
    if (!destination || quoting || user?.role !== "customer") return;
    if (previous) {changePoint(previous.point); setAddress(previous.address); setActiveAddress(previous.id);}
    const revision = addressRevision.current;
    const pointKey = `${destination.lat},${destination.lng}`;
    setConfirmed(true); setQuoting(true); setQuote(null); setQuoteError(""); error("");
    try {
      const result = await post<DeliveryQuote>("delivery-quote", {destination});
      setQuote(result);
      if (!previous && result.address && resolvedPoint.current !== pointKey && addressRevision.current === revision) {
        setAddress(result.address);
        resolvedPoint.current = pointKey;
      }
    }
    catch (e) {setQuoteError(msg(e));}
    finally {setQuoting(false);}
  }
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
    <div className={styles.cart}>
      <aside id="cart-summary" className={`panel ${styles.summary}`} aria-label="خلاصه سفارش">
        <h2><ShoppingBag size={19} aria-hidden="true" /> خلاصه سفارش و اقلام</h2>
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
        <dl className={styles.totals}>
          <div><dt>جمع غذاها</dt><dd>{number(basket.total)} تومان</dd></div>
          <div><dt>هزینهٔ ارسال</dt><dd>{quoting ? "در حال محاسبه…" : waiting ? "—" : `${number(fee)} تومان`}</dd></div>
          <div><dt>مبلغ نهایی</dt><dd>{waiting ? "—" : `${number(payable)} تومان`}</dd></div>
        </dl>
        {user?.role === "customer" ? (
          <button type="submit" form="cart-checkout" className="btn" disabled={busy || waiting}>{busy ? "در حال ارسال…" : "اقدام به سفارش"}</button>
        ) : (
          <Link className="btn" href="/login?next=cart">ورود برای اقدام به سفارش</Link>
        )}
        {err && <p role="alert">{err}</p>}
      </aside>
      <form
        id="cart-checkout"
        className={`panel form ${styles.details}`}
        onSubmit={async (event) => {
          event.preventDefault();
          if (busy || !key.current || waiting) return;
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
              ...(delivery && point && quote ? {deliveryPoint: point, expectedFee: quote.fee} : {}),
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
        <a href="#cart-summary">مشاهده و ویرایش اقلام سفارش</a>
        <fieldset className={styles.group} disabled={busy || quoting || saving}>
          <legend>روش دریافت</legend>
          <div className={styles.options}>
            <label className={styles.option}><input type="radio" name="receive" checked={delivery} onChange={() => mode(true)} /><Bike size={19} /> ارسال با پیک</label>
            <label className={styles.option}><input type="radio" name="receive" checked={!delivery} onChange={() => {mode(false); switchAddress(saved?.length ? "saved" : "new"); if (payment === "terminal") setPayment(defaultPayment);}} /><Store size={19} /> دریافت حضوری</label>
          </div>
        </fieldset>
        <div className={styles.contact}>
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
        </div>
        {delivery && (
          <fieldset className={styles.group}>
            <legend><MapPin size={17} aria-hidden="true" /> آدرس تحویل</legend>
            {customerId && saved === null ? <p role="status">در حال دریافت آدرس‌های من…</p> : <>
            {!!saved?.length && <div className={styles.options}>
              <button className={styles.option} type="button" aria-pressed={addressMode === "saved"} style={addressMode === "saved" ? {borderColor:"#861c36",background:"#fff2f4"} : undefined} disabled={busy || quoting || saving} onClick={() => switchAddress("saved")}><Bookmark size={17} /> آدرس‌های من</button>
              <button className={styles.option} type="button" aria-pressed={addressMode === "new"} style={addressMode === "new" ? {borderColor:"#861c36",background:"#fff2f4"} : undefined} disabled={busy || quoting || saving} onClick={() => switchAddress("new")}><Plus size={17} /> آدرس جدید</button>
            </div>}
            {customerId && addressMode === "saved" ? <>
              <fieldset className={styles.group} disabled={busy || quoting}>
                <legend>یکی از آدرس‌های ذخیره‌شده را انتخاب کنید</legend>
                {saved?.map(row => <label key={row.id} className={styles.option}>
                  <input type="radio" name="saved-address" checked={activeAddress === row.id} onChange={() => void confirmDestination(row)} />
                  <span><strong>{row.label}</strong><br />{row.address}</span>
                </label>)}
              </fieldset>
              {quoting && <p role="status">در حال محاسبهٔ کرایه…</p>}
              {quoteError && <p role="alert">{quoteError} {saved?.some(row => row.id === activeAddress) && <button type="button" disabled={busy || quoting} onClick={() => {const row = saved?.find(item => item.id === activeAddress); if (row) void confirmDestination(row);}}>تلاش دوباره</button>}</p>}
            </> : <>
            <DeliveryMap apiKey={mapKey} origin={origin} canSearch={canSearch} point={point} setPoint={changePoint} setAddress={setAddress} locked={confirmed || busy} />
            <div>
              {confirmed ? <button className="btn" type="button" disabled={busy || quoting || saving} onClick={editDestination}>ویرایش مقصد</button> :
                <button className="btn" type="button" disabled={busy || !point || user?.role !== "customer"} onClick={() => void confirmDestination()}>تأیید مقصد</button>}
              {quoteError ? <p role="alert">{quoteError}</p> : <p role="status">{quoting ? "در حال محاسبهٔ مسافت و کرایه…" : quote ? `مسافت مسیر پیک: ${(quote.meters / 1000).toLocaleString("fa-IR", {maximumFractionDigits:3})} کیلومتر` : user?.role !== "customer" ? "برای محاسبهٔ کرایه وارد حساب مشتری شوید." : "برای محاسبهٔ کرایه، مقصد را انتخاب و تأیید کنید."}</p>}
            </div>
            <label>
              نشانی و جزئیات تحویل
              <textarea name="address" required minLength={6} maxLength={500} readOnly={busy || saving} placeholder="نشانی، پلاک، طبقه و واحد" value={address} onChange={e => {addressRevision.current++; setAddress(e.target.value);}} />
            </label>
          {quote && !quote.address && <p role="status">نشانی خودکار در دسترس نیست؛ لطفاً نشانی و جزئیات تحویل را دستی وارد یا بررسی کنید.</p>}
          {customerId && confirmed && quote && <div className={styles.contact}>
            <label>عنوان برای ذخیرهٔ اختیاری<input value={addressLabel} disabled={busy || saving} maxLength={40} placeholder="مثلاً خانه یا محل کار" onChange={e => setAddressLabel(e.target.value)} /></label>
            <button className={styles.option} type="button" disabled={busy || saving || !addressLabel.trim() || address.trim().length < 6} onClick={() => void saveAddress()}><Bookmark size={17} /> {saving ? "در حال ذخیره…" : "ذخیره در آدرس‌های من"}</button>
          </div>}
          </>}
          {addressNote && <p role="status">{addressNote}</p>}
          </>}
          </fieldset>
        )}
        <fieldset className={styles.group} disabled={busy}>
          <legend><WalletCards size={17} aria-hidden="true" /> روش پرداخت</legend>
          <p role="status">مبلغ قابل پرداخت{delivery ? " با هزینهٔ ارسال" : ""}: {waiting ? "پس از تأیید مقصد مشخص می‌شود" : <strong>{number(payable)} تومان</strong>}</p>
          <div className={styles.options}>
            {payments.map(({value, label, Icon}) => <label key={value} className={styles.option}><input type="radio" name="method" value={value} checked={payment === value} onChange={() => {setPayment(value); setCopyNote("");}} required /><Icon size={19} /> {label}</label>)}
          </div>
          {payment === "transfer" && <>
            {hasCard ? <div aria-label="کارت مقصد" style={{background:"linear-gradient(135deg,#841c37,#481326)",borderRadius:"1rem",padding:"1rem",color:"white"}}>
              <Landmark size={22} aria-hidden="true" /> کارت مقصد فودکورت
              <p dir="ltr" style={{fontSize:"1.3rem",letterSpacing:".08em"}}>{card.match(/.{4}/g)?.join(" ")}</p>
            </div> : <p role="status">شمارهٔ کارت مقصد هنوز توسط فودکورت تنظیم نشده است.</p>}
            <div className={styles.options}>
              {hasCard && <button type="button" className={styles.option} onClick={() => void copy(card, "شمارهٔ کارت")}><Copy size={17} /> کپی شماره کارت</button>}
              <button type="button" className={styles.option} disabled={waiting || !hasCard} onClick={() => void copy(String(payable), "مبلغ به تومان")}><Copy size={17} /> کپی مبلغ نهایی (تومان)</button>
            </div>
            {copyNote && <p role="status">{copyNote}</p>}
          </>}
        </fieldset>
      </form>
    </div>
  );
}
