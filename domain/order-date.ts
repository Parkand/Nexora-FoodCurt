export const orderTimeZone = "Asia/Tehran";
const persian = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  timeZone: orderTimeZone, year: "numeric", month: "numeric", day: "numeric",
});
export type PersianDay = { year: number; month: number; day: number };
export function persianDay(date = new Date()): PersianDay {
  const parts = persian.formatToParts(date);
  const get = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day") };
}
export function persianKey({ year, month, day }: PersianDay) {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
export function orderDate(value: string): string | null {
  if (!/^1[2345]\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return null;
  const [year] = value.split("-").map(Number);
  const ms = 86_400_000;
  let lower = Date.UTC(year + 621, 0, 1) / ms, upper = Date.UTC(year + 622, 6, 1) / ms;
  while (lower <= upper) {
    const middle = Math.floor((lower + upper) / 2);
    const date = new Date(middle * ms);
    const key = persianKey(persianDay(date));
    if (key === value) return date.toISOString().slice(0, 10);
    if (key < value) lower = middle + 1;
    else upper = middle - 1;
  }
  return null;
}
