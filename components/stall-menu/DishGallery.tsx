"use client";
import { useEffect, useState } from "react";
import { maxDishImages } from "@/domain/dish-images";
import { number } from "../shared/client";
import styles from "./gallery.module.css";

export type GalleryItem = { key: string; source: string | File };
function Preview({ source, large }: { source: string | File; large?: boolean }) {
  const [local, setLocal] = useState("");
  useEffect(() => {
    if (typeof source === "string") return;
    const url = URL.createObjectURL(source);
    setLocal(url);
    return () => URL.revokeObjectURL(url);
  }, [source]);
  const url = typeof source === "string" ? source : local;
  return url ? <img className={large ? styles.large : styles.thumb} src={url} alt={large ? "پیش‌نمایش تصویر غذا" : ""} /> : null;
}
export default function DishGallery({ items, update }: { items: GalleryItem[]; update: (items: GalleryItem[]) => void }) {
  const [selected, select] = useState("");
  const [error, setError] = useState("");
  const active = Math.max(0, items.findIndex((item) => item.key === selected));
  function add(files: FileList | null, replace = false) {
    if (!files?.length) return;
    const next = Array.from(files);
    if (next.some((file) => file.size === 0 || file.size > 5 * 1024 * 1024)) { setError("حجم هر تصویر باید بیش از صفر و حداکثر ۵ مگابایت باشد"); return; }
    if (next.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) { setError("فرمت تصویر باید JPEG، PNG یا WebP باشد"); return; }
    if (items.length + next.length - (replace ? 1 : 0) > maxDishImages) { setError("حداکثر پنج تصویر مجاز است"); return; }
    const entries = next.map((source, i) => ({ key: `${Date.now()}-${i}`, source }));
    const result = items.slice();
    if (replace) result.splice(active, 1, ...entries); else result.push(...entries);
    update(result); select(entries[0].key); setError("");
  }
  function move(to: number) {
    const next = items.slice(); next.splice(to, 0, ...next.splice(active, 1));
    select(items[active].key); update(next);
  }
  return <fieldset className={styles.gallery}>
    <legend>گالری غذا · حداکثر ۵ تصویر</legend>
    {items[active] && <Preview source={items[active].source} large />}
    <div className={styles.items}>{items.map((item,i) => <button type="button" key={item.key} onClick={() => select(item.key)} aria-pressed={active===i} aria-label={`تصویر ${number(i+1)}${i === 0 ? "، کاور" : ""}`}>
      <Preview source={item.source} /><small>{i === 0 ? "کاور" : number(i+1)}</small>
    </button>)}</div>
    {!!items.length && <>
      <div className={styles.items}>
        <button type="button" className="btn" disabled={active===0} onClick={() => move(0)}>تعیین کاور</button>
        <button type="button" className="btn" disabled={active===0} onClick={() => move(active-1)}>یک جایگاه جلو</button>
        <button type="button" className="btn" disabled={active===items.length-1} onClick={() => move(active+1)}>یک جایگاه عقب</button>
        <button type="button" className="btn" onClick={() => { update(items.filter((_,i) => i!==active)); setError(""); }}>حذف تصویر انتخابی</button>
      </div>
      <label>جایگزینی تصویر انتخابی <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { add(event.currentTarget.files,true); event.currentTarget.value=""; }} /></label>
    </>}
    {items.length < maxDishImages && <label>افزودن تصویر <input type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={(event) => { add(event.currentTarget.files); event.currentTarget.value=""; }} /></label>}
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
