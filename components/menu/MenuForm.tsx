"use client";
import StallPicker from "@/components/stalls/StallPicker";
import { useState } from "react";
import {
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
import { number } from "../shared/client";
const icons = [LayoutGrid, Sandwich, Pizza, Utensils, Salad, Coffee, Flame];
export default function MenuForm({
  data, preview=false,
}: {
  preview?:boolean;
  data: Awaited<ReturnType<typeof catalog>>;
}) {
  const [cat, setCat] = useState("همه"),
    [page, setPage] = useState(1),
    [stall, pick] = useState("");
  const cats = ["همه", ...new Set(data.dishes.filter(item=>!stall||item.stall===stall).map((item) => item.category))];
  const slots=new Map(data.stalls.map(item=>[item.id,item.slot??Infinity]));
  const dishes = [...data.dishes].sort((a,b)=>(slots.get(a.stall)??Infinity)-(slots.get(b.stall)??Infinity)).filter(
    (dish) =>
      (cat === "همه" || dish.category === cat) &&
      (!stall || dish.stall === stall),
  );
  const pages = Math.ceil(dishes.length / 15);
  const current = Math.min(page, pages || 1);
  function changePage(next: number) {
    setPage(next);
    document.getElementById("menu")?.scrollIntoView({block:"start"});
  }
  return (
    <section id="menu" aria-label="انتخاب غذا">
      <StallPicker options={data.stalls} allLabel="همه غرفه‌ها" value={stall} onPick={id=>{pick(id);setCat("همه");setPage(1)}}/>
      <div className="filters">
        <div className="chips">
          {cats.map((category, index) => {
            const Icon = icons[index % icons.length];
            return (
              <button
                key={category}
                className={cat === category ? "chip selected" : "chip"}
                aria-pressed={cat === category}
                onClick={() => {setCat(category);setPage(1)}}
              >
                <Icon size={16} />
                {category === "همه" ? "همه غذاها" : category}
              </button>
            );
          })}
        </div>

      </div>
      <div className="food-grid">
        {dishes.slice((current-1)*15,current*15).map((dish) => {
          const owner = data.stalls.find((item) => item.id === dish.stall);
          const now = new Date().toISOString();
          return (
            <DishCard
              preview={preview} key={dish.id}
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
      {pages>1 && <nav className="menu-pagination" aria-label="صفحه‌بندی غذاها">
        <button className="chip" disabled={current===1} onClick={()=>changePage(current-1)}>قبلی</button>
        <span aria-live="polite">صفحه {number(current)} از {number(pages)}</span>
        <button className="chip" disabled={current===pages} onClick={()=>changePage(current+1)}>بعدی</button>
      </nav>}
      {!dishes.length && <p className="empty">غذایی با این مشخصات پیدا نشد.</p>}
    </section>
  );
}
