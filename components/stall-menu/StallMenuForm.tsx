"use client";
import StallPicker,{bySlot} from "@/components/stalls/StallPicker";
import { useState } from "react";
import type { Dish } from "@/domain/types";
import ActionForm from "../shared/ActionForm";
import { post } from "../shared/client";
import { defaultDishImage, dishImages } from "@/domain/dish-images";
import DishGallery, { type GalleryItem } from "./DishGallery";
import styles from "./gallery.module.css";
export default function StallMenuForm({
  dishes,
  stalls,
}: {
  dishes: Dish[];
  stalls: { id: string; name: string }[];
}) {
  const [stall,pick]=useState([...stalls].sort(bySlot)[0]?.id||""),[id,select]=useState("");
  const own=dishes.filter(item=>item.stall===stall),dish=own.find(item=>item.id===id);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  function choose(id: string) {
    select(id);
    const item = own.find((dish) => dish.id === id);
    const images = item ? dishImages(item) : [];
    setGallery(images.map((source) => ({ source, key: source })));
  }
  if(!stall)return <p className="empty">غرفه‌ای برای مدیریت منو وجود ندارد.</p>;
  return (<div className={`stack menu-studio ${styles.studio}`}><StallPicker options={stalls} value={stall} onPick={next=>{pick(next);select("");setGallery([]);}}/>
      <section className="panel"><div className="spread"><h2>غذاهای {stalls.find(item=>item.id===stall)?.name}</h2><button className="btn" onClick={()=>choose("new")}>＋ غذای جدید</button></div><div className="compact-cards">{own.map(item=><button key={item.id} className="stall-tile" aria-pressed={id===item.id} onClick={()=>choose(item.id)}><img className="dish-thumb" src={item.image} alt=""/><b>{item.title}</b><small>{item.available?"موجود":"ناموجود"}</small></button>)}</div>{!own.length&&<p>هنوز غذایی برای این غرفه ثبت نشده است.</p>}</section>
      {id&&<ActionForm
        key={stall+id}
        label="ذخیره غذا"
        submit={async (form) => {
          const images: string[] = [];
          for (const item of gallery) {
            const source = item.source;
            if (typeof source === "string") { images.push(source); continue; }
            const upload = new FormData();
            upload.set("file", source);
            const result = await fetch("/api/upload", { method: "POST", body: upload });
            const data = await result.json();
            if (!result.ok) throw Error(data.error);
            images.push(data.url);
          }
          if (!images.length) images.push(defaultDishImage);
          const savedId=dish?.id||(id !== "new" ? id : crypto.randomUUID());
          await post("manage", {
            action: "dish",
            value: {
              ...Object.fromEntries(form),
              id: savedId,
              image: images[0],
              images,
              available: form.has("available"),
              price: Number(form.get("price")),
              minutes: Number(form.get("minutes")),
            },
          });setGallery(images.map((source) => ({ source, key: source })));select(savedId);
        }}
      >
        <div className={styles.layout}><div className={styles.fields}>
        <label>
          نام غذا
          <input required name="title" defaultValue={dish?.title} />
        </label>
        <input type="hidden" name="stall" value={stall}/>
        <label>
          توضیح
          <textarea name="description" defaultValue={dish?.description} />
        </label>
        <label>
          دسته
          <input name="category" required defaultValue={dish?.category} />
        </label>
        <label>
          قیمت (تومان)
          <input
            type="number"
            min="1"
            name="price"
            required
            defaultValue={dish?.price}
          />
        </label>
        <label>
          دقیقه تا بسته‌بندی
          <input
            type="number"
            name="minutes"
            min="1"
            required
            defaultValue={dish?.minutes}
          />
        </label>
        <span>
          <input
            type="checkbox"
            name="available"
            defaultChecked={dish?.available ?? true}
          />{" "}
          قابل سفارش
        </span>
        </div><DishGallery items={gallery} update={setGallery} /></div>
      </ActionForm>}
    </div>
  );
}
