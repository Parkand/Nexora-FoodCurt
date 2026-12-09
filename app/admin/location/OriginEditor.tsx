"use client";
import {useState} from "react";
import {Pencil} from "lucide-react";
import type {DeliveryPoint} from "@/domain/types";
import DeliveryMap from "@/components/cart/DeliveryMap";
import styles from "@/components/cart/CartForm.module.css";
import {post,msg,toast} from "@/components/shared/client";
const ignoreAddress = () => {};
export default function OriginEditor({apiKey,saved}:{apiKey:string;saved:DeliveryPoint|null}) {
  const [point,setPoint] = useState(saved), [current,setCurrent] = useState(saved);
  const [editing,setEditing] = useState(!saved), [busy,setBusy] = useState(false);
  return <div className={styles.cart} style={{display:"block",marginBlockStart:".6rem"}}>
    <DeliveryMap apiKey={apiKey} canSearch={false} origin={current} point={point} setPoint={setPoint} setAddress={ignoreAddress} editingOrigin locked={!editing || busy} />
    {current && !editing && <button type="button" className="btn" onClick={() => setEditing(true)}><Pencil size={17} /> ویرایش موقعیت</button>}
    {editing && <div style={{display:"flex",gap:".5rem",flexWrap:"wrap"}}>
      <button type="button" className="btn" disabled={!point || busy} onClick={async () => {
        if (!point || busy) return;
        setBusy(true);
        try {await post("manage",{action:"foodcourt-origin",value:point}); setCurrent(point); setEditing(false); toast("موقعیت فودکورت ذخیره شد.");}
        catch (error) {toast(msg(error),true);}
        finally {setBusy(false);}
      }}>{busy ? "در حال ذخیره…" : "ذخیره موقعیت"}</button>
      {current && <button type="button" disabled={busy} onClick={() => {setPoint(current); setEditing(false);}}>انصراف</button>}
    </div>}
  </div>;
}
