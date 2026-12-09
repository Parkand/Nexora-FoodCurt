"use client";
import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {MapPin, LocateFixed, Search} from "lucide-react";
import type {DeliveryPoint} from "@/domain/types";
import {post, msg, toast} from "../shared/client";
const cdn = "https://static.neshan.org/sdk/maplibre/5.24.3/neshan-maplibre-sdk";
const initial = {lat: 35.6892, lng: 51.389};
type Coords = [number, number];
type NMap = {on(event: "click", fn: (e: {lngLat: DeliveryPoint}) => void): void; on(event: "load" | "render", fn: () => void): void; isStyleLoaded?(): boolean; addControl(control: unknown): void; getCenter(): DeliveryPoint; project(coords: Coords): {x: number; y: number}; easeTo(options: {center: Coords; zoom: number}): void; resize?(): void; remove(): void};
function placePin(map: NMap, element: HTMLSpanElement | null, point: DeliveryPoint | null) {
  if (!element || !point || typeof map.project !== "function") return;
  const {x, y} = map.project([point.lng, point.lat]);
  if (Number.isFinite(x) && Number.isFinite(y)) element.style.transform = `translate(${x}px,${y}px) translate(-50%,-100%)`;
}
type SDK = {Map: new (options: {container: HTMLElement; style: string; center: Coords; zoom: number; apiKey: string}) => NMap; NavigationControl?: new () => unknown};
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
export default function DeliveryMap({apiKey, canSearch, origin, point, setPoint, setAddress, editingOrigin = false, locked = false}: {
  locked?: boolean;
  editingOrigin?: boolean;
  apiKey: string; canSearch: boolean; origin: DeliveryPoint | null; point: DeliveryPoint | null;
  setPoint: (p: DeliveryPoint | null) => void; setAddress: (a: string) => void;
}) {
  const element = useRef<HTMLDivElement>(null), map = useRef<NMap | null>(null);
  const originPin = useRef<HTMLSpanElement>(null), selectedPin = useRef<HTMLSpanElement>(null);
  const selected = useRef(point);
  const pendingCenter = useRef<DeliveryPoint | null>(null);
  const geoRequest = useRef(0);
  const lockedRef = useRef(locked);
  const [locating, setLocating] = useState(false);
  useEffect(() => () => {geoRequest.current++;}, []);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [query, setQuery] = useState(""), [results, setResults] = useState<Result[]>([]);
  const [message, setMessage] = useState(""), [searching, setSearching] = useState(false);
  useEffect(() => {if (!locked && message) {toast(message, true); setMessage("");}}, [locked, message]);
  useEffect(() => {if (status === "error") toast("نقشهٔ نشان آماده نشد.", true);}, [status]);
  useLayoutEffect(() => {
    lockedRef.current = locked;
    if (locked) {geoRequest.current++; setLocating(false); setResults([]); setMessage("");}
  }, [locked]);
  useEffect(() => {
    if (!apiKey || !element.current) return;
    let disposed = false, loaded = false;
    let observer: ResizeObserver | undefined;
    const center = origin ?? initial;
    const fallback = window.setTimeout(() => {if (!disposed && !loaded) setStatus("error");}, 16000);
    void loadSdk().then(lib => {
      if (disposed || !element.current) return;
      const instance = map.current = new lib.Map({container: element.current,
        style:"https://static.neshan.org/sdk/maplibre/styles/light.json",
        center: [center.lng, center.lat], zoom: 12, apiKey});
      const ready = () => {if (!disposed && !loaded) {loaded = true; window.clearTimeout(fallback); setStatus("ready");}};
      instance.on("load", ready);
      instance.on("render", () => {
        if (disposed) return;
        if (!loaded && instance.isStyleLoaded?.()) ready();
        placePin(instance, originPin.current, origin);
        placePin(instance, selectedPin.current, selected.current);
      });
      instance.on("click", ({lngLat}) => {if (!disposed && loaded && !lockedRef.current) setPoint({lat: lngLat.lat, lng: ((lngLat.lng + 180) % 360 + 360) % 360 - 180});});
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(() => {if (!disposed && element.current?.clientWidth) instance.resize?.();});
        observer.observe(element.current);
      }
      if (lib.NavigationControl) instance.addControl(new lib.NavigationControl());
    }).catch(() => {if (!disposed) setStatus("error");});
    return () => {disposed = true; observer?.disconnect(); window.clearTimeout(fallback); map.current?.remove(); map.current = null;};
  }, [apiKey, origin, setPoint]);
  useEffect(() => {
    selected.current = point;
    if (!map.current) return;
    placePin(map.current, originPin.current, origin);
    placePin(map.current, selectedPin.current, point);
    if (point && status === "ready" && pendingCenter.current === point) {
      pendingCenter.current = null;
      map.current.easeTo({center:[point.lng,point.lat], zoom:16});
    }
  }, [point, status, origin]);
  function select(p: DeliveryPoint) {if (lockedRef.current) return; pendingCenter.current = p; setPoint(p);}
  function locate() {
    if (lockedRef.current) return;
    setMessage("");
    if (!window.isSecureContext || !navigator.geolocation) {
      setMessage("موقعیت‌یابی در این مرورگر یا نشانی در دسترس نیست؛ نشانی را دستی وارد کنید.");
      return;
    }
    const request = ++geoRequest.current;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (request !== geoRequest.current) return;
      setLocating(false);
      select({lat:coords.latitude,lng:coords.longitude});
    }, (error) => {
      if (request !== geoRequest.current) return;
      setLocating(false);
      setMessage(error.code === 1 ? "اجازهٔ موقعیت مکانی داده نشد؛ مجوز مرورگر را بررسی کنید یا نشانی را دستی وارد کنید." : "موقعیت به دست نیامد؛ دوباره تلاش کنید یا نشانی را دستی وارد کنید.");
    }, {timeout:10000});
  }
  async function search() {
    if (lockedRef.current || !map.current || searching || query.trim().length < 3) return;
    setSearching(true); setMessage(""); setResults([]);
    try {
      const {lat, lng} = map.current.getCenter();
      const items = await post<Result[]>("neshan-search", {term: query.trim(), center: {lat, lng: ((lng + 180) % 360 + 360) % 360 - 180}});
      if (lockedRef.current) return;
      setResults(items); if (!items.length) setMessage("نتیجه‌ای پیدا نشد؛ نقطه را روی نقشه انتخاب کنید.");
    } catch (error) {setMessage(msg(error));}
    finally {setSearching(false);}
  }
  return <div className="cart-map-box">
    {!locked && <div className="cart-map-actions">
      <button type="button" disabled={locating} onClick={locate}><LocateFixed size={16} /> {locating ? "در حال دریافت موقعیت…" : "موقعیت فعلی من"}</button>
      {point && <button type="button" onClick={() => {pendingCenter.current = null; setPoint(null);}}>حذف نقطه</button>}
    </div>}
    {!locked && canSearch && status === "ready" && <div className="cart-map-search">
      <input aria-label="جست‌وجوی نشانی" placeholder="جست‌وجوی نشانی" value={query} maxLength={120} onChange={e => {setQuery(e.target.value); setResults([]); setMessage("");}} onKeyDown={e => {if (e.key === "Enter") {e.preventDefault(); void search();}}} />
      <button type="button" aria-label="جست‌وجو" disabled={searching || query.trim().length < 3} onClick={() => void search()}><Search size={18} /></button>
    </div>}
    {!locked && !!results.length && <ul className="cart-map-results">{results.map((r,i) => <li key={i}><button type="button" onClick={() => {select(r.point); setAddress(r.address || r.title); setResults([]);}}>{r.title}{r.address && <small>{r.address}</small>}</button></li>)}</ul>}
    {apiKey && <div className="cart-map-frame" inert={locked}>
      <div ref={element} className="cart-live-map" role="region" aria-label="نقشهٔ زندهٔ نشان" />
      {origin && !editingOrigin && <span ref={originPin} className="cart-map-pin" style={{color:"#901b36"}}><MapPin size={26} />مبدأ: فودکورت</span>}
      {point && <span ref={selectedPin} className="cart-map-pin" style={{color: editingOrigin ? "#901b36" : "#1763ac"}}><MapPin size={26} />{editingOrigin ? "مبدأ انتخابی" : "مقصد تحویل"}</span>}
    </div>}
    {!editingOrigin && status === "ready" && <div className="cart-map-legend"><span>{origin ? "● مبدأ: فودکورت" : "مبدأ فودکورت تنظیم نشده است"}</span><span>● مقصد تحویل</span></div>}
    {!locked && status === "ready" && <div className="cart-map-actions">
      <button type="button" onClick={() => {if (map.current) {const {lat,lng} = map.current.getCenter(); setPoint({lat,lng: ((lng + 180) % 360 + 360) % 360 - 180});}}}><MapPin size={16} /> انتخاب مرکز نقشه</button>
    </div>}
    {!locked && <p className="cart-map-note" role="status">{editingOrigin && point ? "مختصات مبدأ انتخاب شد؛ برای ثبت نهایی ذخیره کنید." : point ? "مختصات مقصد انتخاب شد؛ نشانی و جزئیات تحویل را هم وارد کنید." : !apiKey ? "نقشهٔ نشان تنظیم نشده است؛ نشانی را دستی وارد کنید." : status === "loading" ? "در حال بارگیری نقشهٔ نشان…" : status === "error" ? "نقشه آماده نشد؛ می‌توانید موقعیت فعلی یا نشانی دستی را وارد کنید." : editingOrigin ? "مبدأ را روی نقشه انتخاب کنید." : "نقطهٔ تحویل را روی نقشه انتخاب کنید."}</p>}
  </div>;
}
