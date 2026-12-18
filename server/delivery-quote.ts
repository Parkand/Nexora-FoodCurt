import {insist} from "../domain/rules";
import {isDeliveryPoint} from "../domain/types";
import {db, type Conn} from "./db";
import {readFoodCourtOrigin} from "./foodcourt-origin";

export type Tariff = {rate: number; maxKm: number};
export function isDeliveryTariff(value: unknown): value is Tariff {
  const row = value as Partial<Tariff> | null;
  return !!row && typeof row.rate === "number" && Number.isSafeInteger(row.rate) && row.rate > 0 && row.rate <= 100000000 &&
    typeof row.maxKm === "number" && Number.isInteger(row.maxKm) && row.maxKm > 0 && row.maxKm <= 1000;
}
export async function readDeliveryTariff(client: Pick<Conn, "query"> = db) {
  const row = (await client.query("SELECT rate, max_km FROM delivery_tariffs WHERE id='main'")).rows[0];
  if (!row) return null;
  const tariff = {rate: Number(row.rate), maxKm: row.max_km};
  return isDeliveryTariff(tariff) ? tariff : null;
}
export async function saveDeliveryTariff(client: Pick<Conn, "query">, tariff: Tariff) {
  await client.query(
    "INSERT INTO delivery_tariffs(id, rate, max_km) VALUES('main', $1, $2) ON CONFLICT (id) DO UPDATE SET rate=EXCLUDED.rate, max_km=EXCLUDED.max_km",
    [tariff.rate, tariff.maxKm],
  );
}
export type DeliveryQuote = {meters: number; fee: number; address?: string};
export async function deliveryQuoteWithAddress(destination: unknown): Promise<DeliveryQuote> {
  const quote = await deliveryQuote(destination);
  if (!isDeliveryPoint(destination)) return quote;
  const key = process.env.NESHAN_ROUTING_API_KEY?.trim();
  if (!key) return quote;
  try {
    const url = new URL("https://api.neshan.org/v5/reverse");
    url.searchParams.set("lat", String(destination.lat));
    url.searchParams.set("lng", String(destination.lng));
    const response = await fetch(url, {headers: {"Api-Key": key}, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(2000)});
    if (!response.ok) return quote;
    const data = await response.json() as {formatted_address?: unknown} | null;
    const address = typeof data?.formatted_address === "string" ? data.formatted_address.trim() : "";
    return address ? {...quote, address} : quote;
  } catch { return quote; }
}
export async function deliveryQuote(destination: unknown, client: Pick<Conn, "query"> = db): Promise<DeliveryQuote> {
  insist(isDeliveryPoint(destination), "مقصد را روی نقشه انتخاب کنید");
  const [origin, tariff] = await Promise.all([readFoodCourtOrigin(client), readDeliveryTariff(client)]);
  insist(isDeliveryPoint(origin) && tariff, "مبدأ یا تعرفهٔ ارسال هنوز تنظیم نشده است");
  const key = process.env.NESHAN_ROUTING_API_KEY?.trim();
  insist(key, "سرویس مسیریابی هنوز تنظیم نشده است");
  const url = new URL("https://api.neshan.org/v4/direction");
  url.searchParams.set("type", "motorcycle");
  url.searchParams.set("origin", `${origin.lat},${origin.lng}`);
  url.searchParams.set("destination", `${destination.lat},${destination.lng}`);
  url.searchParams.set("alternative", "false");
  const data = await (async () => {
    try {
      const response = await fetch(url, {headers: {"Api-Key": key}, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(4000)});
      if (!response.ok) return null;
      return await response.json() as {routes?: {legs?: {distance?: {value?: number}}[]}[]};
    } catch { return null; }
  })();
  insist(data, "مسیریابی در دسترس نیست؛ دوباره تلاش کنید یا دریافت حضوری را انتخاب کنید");
  const legs = data.routes?.[0]?.legs;
  insist(Array.isArray(legs) && legs.length > 0, "برای این مقصد مسیر قابل ارسال پیدا نشد");
  const meters = legs.reduce((sum, leg) => {
    const value = leg?.distance?.value;
    insist(typeof value === "number" && Number.isSafeInteger(value) && value >= 0, "مسافت مسیر قابل محاسبه نیست");
    return sum + value;
  }, 0);
  insist(meters <= tariff.maxKm * 1000, "به این محدوده ارسال نداریم");
  return {meters, fee: Math.round(tariff.rate * meters / 1000)};
}
