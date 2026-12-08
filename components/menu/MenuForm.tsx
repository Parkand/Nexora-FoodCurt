"use client";
import { useState } from "react";
import {
  Search,
  LayoutGrid,
  Sandwich,
  Pizza,
  Salad,
  Coffee,
  Flame,
  Utensils,
} from "lucide-react";
import type { catalog } from "@/server/catalog";
import DishCard from "./DishCard";
import { norm, membership } from "@/domain/rules";
import { number } from "../shared/client";
const icons = [LayoutGrid, Sandwich, Pizza, Utensils, Salad, Coffee, Flame];
export default function MenuForm({
  data,
}: {
  data: Awaited<ReturnType<typeof catalog>>;
}) {
  const [cat, setCat] = useState("همه"),
    [query, search] = useState(""),
    [stall, pick] = useState("");
  const cats = ["همه", ...new Set(data.dishes.map((item) => item.category))];
  const dishes = data.dishes.filter(
    (dish) =>
      (cat === "همه" || dish.category === cat) &&
      (!stall || dish.stall === stall) &&
      norm(dish.title + " " + dish.description).includes(norm(query)),
  );
  return (
    <section id="menu">
      <div className="menu-head">
        <div>
          <small className="eyebrow">THE FOOD DIRECTORY</small>
          <h2>
            منوی غرفه‌ها<span className="red">.</span>
          </h2>
        </div>
        <label className="search">
          <Search size={18} />
          <input
            type="search"
            aria-label="جستجوی غذا"
            placeholder="دنبال چه طعمی می‌گردی؟"
            value={query}
            onChange={(event) => search(event.target.value)}
          />
        </label>
      </div>
      <div className="filters">
        <div className="chips">
          {cats.map((category, index) => {
            const Icon = icons[index % icons.length];
            return (
              <button
                key={category}
                className={cat === category ? "chip selected" : "chip"}
                onClick={() => setCat(category)}
              >
                <Icon size={16} />
                {category === "همه" ? "همه غذاها" : category}
              </button>
            );
          })}
        </div>
        <select
          aria-label="انتخاب غرفه"
          value={stall}
          onChange={(event) => pick(event.target.value)}
        >
          <option value="">همه غرفه‌ها</option>
          {data.stalls.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </div>
      <div className="collection">
        <h3>{cat === "همه" ? "انتخاب‌های منو" : cat}</h3>
        <span>{number(dishes.length)} غذا</span>
      </div>
      <div className="food-grid">
        {dishes.map((dish) => {
          const owner = data.stalls.find((item) => item.id === dish.stall);
          const now = new Date().toISOString();
          return (
            <DishCard
              key={dish.id}
              dish={dish}
              stall={owner?.name || ""}
              open={
                !!owner &&
                dish.available &&
                (!owner.until || owner.until <= now) &&
                owner.members.some(
                  (m) => m.start <= now && (!m.end || m.end > now) && m.call,
                )
              }
            />
          );
        })}
      </div>
      {!dishes.length && <p className="empty">غذایی با این مشخصات پیدا نشد.</p>}
    </section>
  );
}
