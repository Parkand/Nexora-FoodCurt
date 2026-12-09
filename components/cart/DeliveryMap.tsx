"use client";
import {useEffect, useRef, useState} from "react";
import {MapPin, LocateFixed, Search} from "lucide-react";
import type {DeliveryPoint} from "@/domain/types";
import {post, msg} from "../shared/client";
const cdn = "https://static.neshan.org/sdk/maplibre/5.24.3/neshan-maplibre-sdk";
const initial = {lat: 35.6892, lng: 51.389};
type Coords = [number, number];
type NMap = {on(event: "click", fn: (e: {lngLat: DeliveryPoint}) => void): void; on(event: "load" | "error", fn: () => void): void; addControl(control: unknown): void; getCenter(): DeliveryPoint; easeTo(options: {center: Coords; zoom: number}): void; remove(): void};
type Marker = {setLngLat(coords: Coords): Marker; addTo(map: NMap): Marker; remove(): void};
type SDK = {Map: new (options: {container: HTMLElement; style: string; center: Coords; zoom: number; apiKey: string}) => NMap; Marker: new (options: {color: string}) => Marker; NavigationControl: new () => unknown};
type Result = {point: DeliveryPoint; title: string; address: string};
let sdkPromise: Promise<SDK> | undefined;
const sdk = () => (window as Window & {maplibregl?: SDK}).maplibregl;
function loadSdk() {
  if (!document.getElementById("nx-neshan-css")) {
    const css = document.createElement("link");
    css.id = "nx-neshan-css"; css.rel = "stylesheet"; css.href = cdn + ".css";
    document.head.append(css);
  }
  if (sdk()) return Promise.resolve(sdk()!);
  return sdkPromise ??= new Promise<SDK>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {window.clearTimeout(timer); script.remove(); reject(new Error("Neshan SDK unavailable"));};
    const timer = window.setTimeout(fail, 12000);
    script.src = cdn + ".umd.js";
    script.onload = () => {const lib = sdk(); if (!lib) return fail(); window.clearTimeout(timer); resolve(lib);};
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => {sdkPromise = undefined; throw error;});
}
export default function DeliveryMap({apiKey, canSearch, point, setPoint, setAddress}: {
  apiKey: string; canSearch: boolean; point: DeliveryPoint | null;
  setPoint: (p: DeliveryPoint | null) => void; setAddress: (a: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null), map = useRef<NMap | null>(null);
  const marker = useRef<Marker | null>(null), library = useRef<SDK | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState(""), [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState(""), [searching, setSearching] = useState(false);
  useEffect(() => {
    if (!apiKey || !element.current) return;
    let disposed = false, loaded = false;
    const fallback = window.setTimeout(() => {if (!disposed && !loaded) setStatus("error");}, 16000);
    void loadSdk().then(lib => {
      if (disposed || !element.current) return;
      library.current = lib;
      const instance = map.current = new lib.Map({container: element.current,
        style:"https://static.neshan.org/sdk/maplibre/styles/light.json",
        center: [initial.lng, initial.lat], zoom: 12, apiKey});
      instance.addControl(new lib.NavigationControl());
      instance.on("load", () => {if (!disposed) {loaded = true; window.clearTimeout(fallback); setStatus("ready");}});
      instance.on("error", () => {if (!disposed && !loaded) setStatus("error");});
      instance.on("click", ({lngLat}) => {if (!disposed && loaded) setPoint({lat: lngLat.lat, lng: ((lngLat.lng + 180) % 360 + 360) % 360 - 180});});
    }).catch(() => {if (!disposed) setStatus("error");});
    return () => {disposed = true; window.clearTimeout(fallback); marker.current?.remove(); marker.current = null; map.current?.remove(); map.current = null; library.current = null;};
  }, [apiKey, setPoint]);
  useEffect(() => {
    if (!point) {marker.current?.remove(); marker.current = null; return;}
    if (status !== "ready" || !map.current || !library.current) return;
    marker.current ??= new library.current.Marker({color: "#901b36"}).setLngLat([point.lng, point.lat]).addTo(map.current);
    marker.current.setLngLat([point.lng, point.lat]);
  }, [point, status]);
  function select(p: DeliveryPoint) {setPoint(p); map.current?.easeTo({center:[p.lng,p.lat], zoom:16});}
  async function search() {
    if (!map.current || searching || query.trim().length < 3) return;
    setSearching(true); setMessage(""); setResults([]);
    try {
      const {lat, lng} = map.current.getCenter();
      const items = await post<Result[]>("neshan-search", {term: query.trim(), center: {lat, lng: ((lng + 180) % 360 + 360) % 360 - 180}});
      setResults(items); if (!items.length) setMessage("نتیجه‌ای پیدا نشد؛ نقطه را روی نقشه انتخاب کنید.");
    } catch (error) {setMessage(msg(error));}
    finally {setSearching(false);}
  }
  if (!apiKey) return <p className="cart-map-note">نقشهٔ نشان تنظیم نشده است. نشانی را دستی وارد کنید.</p>;
  return <div className="cart-map-box">
    {canSearch && status === "ready" && <div className="cart-map-search">
      <input aria-label="جست‌وجوی نشانی" placeholder="جست‌وجوی نشانی" value={query} maxLength={120} onChange={e => {setQuery(e.target.value); setResults([]); setMessage("");}} onKeyDown={e => {if (e.key === "Enter") {e.preventDefault(); void search();}}} />
      <button type="button" aria-label="جست‌وجو" disabled={searching || query.trim().length < 3} onClick={() => void search()}><Search size={18} /></button>
    </div>}
    {!!results.length && <ul className="cart-map-results">{results.map((r,i) => <li key={i}><button type="button" onClick={() => {select(r.point); setAddress(r.address || r.title); setResults([]);}}>{r.title}{r.address && <small>{r.address}</small>}</button></li>)}</ul>}
    <div ref={element} className="cart-live-map" role="region" aria-label="نقشهٔ زندهٔ نشان" />
    {status === "ready" && <div className="cart-map-actions">
      <button type="button" onClick={() => {if (map.current) {const {lat,lng} = map.current.getCenter(); setPoint({lat,lng: ((lng + 180) % 360 + 360) % 360 - 180});}}}><MapPin size={16} /> انتخاب مرکز نقشه</button>
      <button type="button" onClick={() => {setMessage(""); if (!navigator.geolocation) {setMessage("موقعیت‌یابی در این مرورگر در دسترس نیست."); return;} navigator.geolocation.getCurrentPosition(({coords}) => {if (map.current) select({lat:coords.latitude,lng:coords.longitude});}, () => setMessage("دسترسی به موقعیت ممکن نبود؛ نقطه را روی نقشه انتخاب کنید."), {timeout:8000});}}><LocateFixed size={16} /> موقعیت من</button>
      {point && <button type="button" onClick={() => setPoint(null)}>حذف نقطه</button>}
    </div>}
    <p className="cart-map-note" role="status">{message || (status === "loading" ? "در حال بارگیری نقشهٔ نشان…" : status === "error" ? "نقشه در دسترس نیست. نشانی را دستی وارد کنید." : point ? "نقطهٔ تحویل انتخاب شد؛ نشانی و جزئیات را هم وارد کنید." : "نقطهٔ تحویل را روی نقشه انتخاب کنید.")}</p>
  </div>;
}
