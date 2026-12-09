"use client";
import {useState} from "react";
import type {DeliveryPoint} from "@/domain/types";
import DeliveryMap from "@/components/cart/DeliveryMap";
import styles from "@/components/cart/CartForm.module.css";
import {post, msg} from "@/components/shared/client";
const ignoreAddress = () => {};
export default function OriginEditor({apiKey, saved}: {apiKey: string; saved: DeliveryPoint | null}) {
  const [point, setPoint] = useState(saved), [current, setCurrent] = useState(saved);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  return <div className={styles.cart}><section className="panel form">
    <p>ورودی محل تحویل سفارش به پیک را روی نقشه انتخاب کن و سپس ذخیره کن.</p>
    <DeliveryMap apiKey={apiKey} canSearch={false} origin={saved} point={point} setPoint={setPoint} setAddress={ignoreAddress} editingOrigin />
    {point && <p>مختصات انتخابی: <b dir="ltr">{point.lat.toFixed(6)}, {point.lng.toFixed(6)}</b></p>}
    {current && <p>مبدأ ذخیره‌شده: <b dir="ltr">{current.lat.toFixed(6)}, {current.lng.toFixed(6)}</b></p>}
    <button type="button" className="btn" disabled={!point || busy} onClick={async () => {
      if (!point || busy) return;
      setBusy(true); setMessage("");
      try {await post("manage", {action:"foodcourt-origin", value:point}); setCurrent(point); setMessage("مبدأ فودکورت ذخیره شد.");}
      catch (error) {setMessage(msg(error));}
      finally {setBusy(false);}
    }}>{busy ? "در حال ذخیره…" : "ذخیرهٔ مبدأ فودکورت"}</button>
    {message && <p role="status">{message}</p>}
  </section></div>;
}
