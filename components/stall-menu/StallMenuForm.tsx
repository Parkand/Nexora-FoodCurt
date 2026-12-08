"use client";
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
  const [id, select] = useState(dishes[0]?.id || "new"),
    dish = dishes.find((d) => d.id === id);
  return (
    <div className="stack narrow">
      <select
        value={id}
        onChange={(e) => select(e.target.value)}
        aria-label="انتخاب غذا"
      >
        <option value="new">+ غذای جدید</option>
        {dishes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.title}
          </option>
        ))}
      </select>
      <ActionForm
        key={id}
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
          await post("manage", {
            action: "dish",
            value: {
              ...Object.fromEntries(form),
              id: dish?.id || crypto.randomUUID(),
              available: form.has("available"),
              price: Number(form.get("price")),
              minutes: Number(form.get("minutes")),
            },
          });
        }}
      >
        <label>
          نام غذا
          <input required name="title" defaultValue={dish?.title} />
        </label>
        <label>
          غرفه
          <select name="stall" defaultValue={dish?.stall}>
            {stalls.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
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
      </ActionForm>
    </div>
  );
}
