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
export function BasketProvider({ children,account,kiosk=false }: { children: React.ReactNode;account?:string;kiosk?:boolean }) {
  const storage=account?"nx-cart:"+account:"nx-cart";
  const [items, set] = useState<Item[]>([]),
    [hydrated, ready] = useState(false);
  useEffect(() => {
    if (kiosk) return; // Shared device: never restore a previous customer’s basket.
    try {
      const saved=localStorage.getItem(storage),guest=localStorage.getItem("nx-cart");
      const value = JSON.parse(saved || guest || "[]");
      if(account&&guest&&!saved){localStorage.setItem(storage,guest);localStorage.removeItem("nx-cart")}
      if (Array.isArray(value))
        set(
          value.filter(
            (row) => row?.dish?.id && Number.isInteger(row.qty) && row.qty > 0,
          ),
        );
    } catch {}
    ready(true);
  }, [account,storage,kiosk]);
  useEffect(() => {
    if (!kiosk && hydrated) localStorage.setItem(storage, JSON.stringify(items));
  }, [items, hydrated,storage,kiosk]);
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
