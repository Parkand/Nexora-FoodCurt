"use client";
import StallPicker,{bySlot} from "@/components/stalls/StallPicker";
import { useState } from "react";
import type { Dish } from "@/domain/types";
import ActionForm from "../shared/ActionForm";
import { post } from "../shared/client";
export default function StallMenuForm({
  dishes,
  stalls,
}: {
  dishes: Dish[];
  stalls: { id: string; name: string }[];
}) {
  const [stall,pick]=useState([...stalls].sort(bySlot)[0]?.id||""),[id,select]=useState("");
  const own=dishes.filter(item=>item.stall===stall),dish=own.find(item=>item.id===id);
  if(!stall)return <p className="empty">غرفه‌ای برای مدیریت منو وجود ندارد.</p>;
  return (<div className="stack menu-studio"><StallPicker options={stalls} value={stall} onPick={next=>{pick(next);select("")}}/>
      <section className="panel"><div className="spread"><h2>غذاهای {stalls.find(item=>item.id===stall)?.name}</h2><button className="btn" onClick={()=>select("new")}>＋ غذای جدید</button></div><div className="compact-cards">{own.map(item=><button key={item.id} className="stall-tile" aria-pressed={id===item.id} onClick={()=>select(item.id)}><img className="dish-thumb" src={item.image} alt=""/><b>{item.title}</b><small>{item.available?"موجود":"ناموجود"}</small></button>)}</div>{!own.length&&<p>هنوز غذایی برای این غرفه ثبت نشده است.</p>}</section>
      {id&&<ActionForm
        key={stall+id}
        label="ذخیره غذا"
        submit={async (form) => {
          const file = form.get("file");
          form.delete("file");
          if (file instanceof File && file.size) {
            const upload = new FormData();
            upload.set("file", file);
            const result = await fetch("/api/upload", {
              method: "POST",
              body: upload,
            });
            const data = await result.json();
            if (!result.ok) throw Error(data.error);
            form.set("image", data.url);
          }
          const savedId=dish?.id||crypto.randomUUID();
          await post("manage", {
            action: "dish",
            value: {
              ...Object.fromEntries(form),
              id: savedId,
              available: form.has("available"),
              price: Number(form.get("price")),
              minutes: Number(form.get("minutes")),
            },
          });select(savedId);
        }}
      >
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
        <label>
          بارگذاری تصویر اختصاصی
          <input
            type="file"
            name="file"
            accept="image/jpeg,image/png,image/webp"
          />
        </label>
        <label>
          تصویر منو
          <select name="image" defaultValue={dish?.image}>
            {dish?.image.startsWith("/api/") && (
              <option value={dish.image}>تصویر اختصاصی فعلی</option>
            )}
            {["burger", "pizza", "pasta", "salad", "coffee", "steak"].map(
              (image, i) => (
                <option key={image} value={"/images/" + image + ".webp"}>
                  {["برگر", "پیتزا", "پاستا", "سالاد", "قهوه", "استیک"][i]}
                </option>
              ),
            )}
          </select>
        </label>
        <span>
          <input
            type="checkbox"
            name="available"
            defaultChecked={dish?.available ?? true}
          />{" "}
          قابل سفارش
        </span>
      </ActionForm>}
    </div>
  );
}
