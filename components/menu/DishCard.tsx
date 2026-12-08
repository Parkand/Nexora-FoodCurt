"use client";
import { Plus, Minus, Clock3, Store } from "lucide-react";
import { useBasket } from "../shared/BasketProvider";
import { number } from "../shared/client";
import type { Dish } from "@/domain/types";
export default function DishCard({
  dish, preview=false,
  stall,
  open,
}: {
  preview?:boolean;
  dish: Dish;
  stall: string;
  open: boolean;
}) {
  const cart = useBasket(),
    qty = cart.items.find((row) => row.dish.id === dish.id)?.qty || 0;
  return (
    <article className="food-card">
      <div className="food-image">
        <img src={dish.image} alt={dish.title} />
        <span>
          <Clock3 size={13} /> {number(dish.minutes)} دقیقه
        </span>
      </div>
      <div className="food-copy">
        <small>
          <Store size={13} />
          {stall}
        </small>
        <h3>{dish.title}</h3>
        <p>{dish.description}</p>
        <div className="card-end">
          <strong>
            {number(dish.price)} <small>تومان</small>
          </strong>
          {!preview&&<div className="stepper">
            <button
              disabled={!open}
              aria-label={"افزودن " + dish.title}
              onClick={() => cart.update(dish, 1)}
            >
              <Plus size={16} />
            </button>
            {qty > 0 && (
              <>
                <b>{number(qty)}</b>
                <button
                  aria-label={"کاهش " + dish.title}
                  onClick={() => cart.update(dish, -1)}
                >
                  <Minus size={16} />
                </button>
              </>
            )}
            {!open && <small>ناموجود</small>}
          </div>}
        </div>
      </div>
    </article>
  );
}
