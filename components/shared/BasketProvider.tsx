"use client";
import { createContext, useContext, useEffect, useState } from "react";
import type { Dish } from "@/domain/types";
type Item = { dish: Dish; qty: number };
type Cart = {
  items: Item[];
  update: (dish: Dish, delta: number) => void;
  clear: () => void;
  count: number;
  total: number;
};
const Context = createContext<Cart | null>(null);
export function BasketProvider({ children }: { children: React.ReactNode }) {
  const [items, set] = useState<Item[]>([]),
    [hydrated, ready] = useState(false);
  useEffect(() => {
    try {
      const value = JSON.parse(localStorage.getItem("nx-cart") || "[]");
      if (Array.isArray(value))
        set(
          value.filter(
            (row) => row?.dish?.id && Number.isInteger(row.qty) && row.qty > 0,
          ),
        );
    } catch {}
    ready(true);
  }, []);
  useEffect(() => {
    if (hydrated) localStorage.setItem("nx-cart", JSON.stringify(items));
  }, [items, hydrated]);
  const update = (dish: Dish, delta: number) =>
    set((prev) => {
      const qty = Math.min(
        99,
        (prev.find((row) => row.dish.id === dish.id)?.qty || 0) + delta,
      );
      return [
        ...prev.filter((row) => row.dish.id !== dish.id),
        ...(qty > 0 ? [{ dish, qty }] : []),
      ];
    });
  return (
    <Context.Provider
      value={{
        items,
        update,
        clear: () => set([]),
        count: items.reduce((v, row) => v + row.qty, 0),
        total: items.reduce((v, row) => v + row.dish.price * row.qty, 0),
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useBasket() {
  return useContext(Context)!;
}
