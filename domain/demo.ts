import type { Dish, Stall, Actor, Settings } from "./types";
const names = ["گریل‌خانه", "فورنو", "سبز و تازه", "کافه روما"];
export const stalls: Stall[] = names.map((name, index) => ({
  slot: index+1,
  id: "s" + index,
  name,
  phone: "",
  notes: [],
  members: [{ start: "2020-01-01", end: null, call: true, delivery: true }],
}));
const foods: [number, string, string, string, number, number, string][] = [
  [
    0,
    "برگر امضای نکسورا",
    "برگر",
    "چدار، پیاز کاراملی و سس دودی",
    385000,
    20,
    "burger",
  ],
  [
    1,
    "مارگاریتا ناپلی",
    "پیتزا",
    "موزارلای تازه، ریحان و گوجه",
    345000,
    25,
    "pizza",
  ],
  [
    1,
    "فتوچینی قارچ",
    "پاستا",
    "پاستای تازه با قارچ و پارمزان",
    295000,
    20,
    "pasta",
  ],
  [
    2,
    "سالاد سبز مدیترانه",
    "سالاد",
    "سبزی فصل، زیتون و لیموی تازه",
    245000,
    12,
    "salad",
  ],
  [3, "لاته کلاسیک", "کافه", "اسپرسو و شیر گرم مخملی", 125000, 8, "coffee"],
  [
    0,
    "استیک زغالی",
    "گریل",
    "فیله گریل، سبزیجات و سس فلفل",
    685000,
    35,
    "steak",
  ],
];
export const dishes: Dish[] = foods.map(
  ([stall, title, category, description, price, minutes, image], index) => ({
    id: "d" + index,
    stall: "s" + stall,
    title,
    category,
    description,
    price,
    minutes,
    image: "/images/" + image + ".webp",
    available: true,
  }),
);
export const actors: Actor[] = [
  { id: "manager", role: "manager", name: "مدیر مجموعه" },
  { id: "operations", role: "operations", name: "اپراتور کال‌سنتر" },
  { id: "finance", role: "finance", name: "مسئول مالی" },
  { id: "courier", role: "courier", name: "پیک مجموعه" },
  ...stalls.map((stall) => ({
    id: stall.id,
    role: "stall" as const,
    name: stall.name,
    stall: stall.id,
  })),
];
export const settings: Settings = {
  zones: [
    { name: "مرکز", fee: 35000 },
    { name: "پیرامون", fee: 55000 },
  ],
  seconds: 30,
  tries: 3,
  sms: 2,
  threshold: 3,
  capacity: 3,
};
