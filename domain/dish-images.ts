export const maxDishImages = 5;
export const defaultDishImage = "/images/burger.webp";
export const isDishImage = (value: unknown): value is string => typeof value === "string" && (
  /^\/images\/[a-z0-9-]+\.(webp|jpg|png)$/.test(value) ||
  /^\/api\/media\/[a-f0-9-]{36}$/.test(value)
);
export function validDishImages(value: unknown): value is string[] {
  return Array.isArray(value) && value.length >= 1 && value.length <= maxDishImages && value.every(isDishImage) && new Set(value).size === value.length;
}
export function dishImages(dish: { image: string; images?: string[] }) {
  return [...new Set([dish.image, ...(dish.images ?? [])])].filter(isDishImage).slice(0, maxDishImages);
}
