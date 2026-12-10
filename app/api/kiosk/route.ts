import { NextRequest, NextResponse } from "next/server";
import { insist } from "@/domain/rules";
import { isDeliveryPoint } from "@/domain/types";
import { limit } from "@/server/session";
import { kioskCookie, kioskDevice, pairDevice } from "@/server/kiosk-device";
import { checkout } from "@/server/orders";
import { deliveryQuoteWithAddress } from "@/server/delivery-quote";

export async function POST(request: NextRequest) {
  const json = (body: object, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
  try {
    const origin = request.headers.get("origin");
    insist(origin && new URL(origin).host === request.headers.get("host"), "مبدأ درخواست معتبر نیست");
    const raw = await request.text();
    insist(raw.length <= 16000, "درخواست بیش از حد بزرگ است");
    const body = JSON.parse(raw);
    if (body.action === "pair") {
      await limit("kiosk-global-pair", 150);
      const credential = await pairDevice(String(body.code ?? "").trim().toLowerCase());
      const response = json({ ok: true });
      response.cookies.set(kioskCookie, credential, { path: "/", httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production" });
      return response;
    }
    const credential = request.cookies.get(kioskCookie)?.value ?? "";
    const device = await kioskDevice(credential);
    if (!device) return json({ error: "دستگاه فعال نیست؛ به صفحهٔ اصلی کیوسک برگردید" }, 401);
    if (body.action === "quote") {
      insist(isDeliveryPoint(body.destination), "مقصد معتبر نیست");
      await limit(`kiosk-quote:${device}`, 60);
      return json(await deliveryQuoteWithAddress(body.destination));
    }
    insist(body.action === "checkout" && typeof body.key === "string" && /^[a-f0-9]{32}$/.test(body.key) && Number.isSafeInteger(body.total) && body.total > 0 && typeof body.phone === "string" && body.phone.length <= 24 && typeof body.customer === "string" && typeof body.address === "string" && body.address.length <= 500 && Array.isArray(body.lines) && body.lines.every((line: unknown) => !!line && typeof line === "object" && "id" in line && typeof line.id === "string" && line.id.length <= 160), "اطلاعات سفارش معتبر نیست");
    await limit(`kiosk-order:${device}`, 120);
    return json(await checkout({ id: device, name: "کیوسک", role: "customer", phone: body.phone }, {
      key: body.key, customer: body.customer.trim(), phone: body.phone, mode: body.mode, address: body.address.trim(), method: body.method, lines: body.lines,
      deliveryPoint: body.deliveryPoint, expectedFee: body.expectedFee,
    }, { credential, total: body.total }));
  } catch (e) {
    const message = e instanceof Error && /[\u0600-\u06ff]/.test(e.message) && !("code" in e) ? e.message : "ثبت درخواست انجام نشد؛ دوباره تلاش کنید";
    return json({ error: message }, 400);
  }
}
