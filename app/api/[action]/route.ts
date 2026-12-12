import {customerAddresses} from "@/server/customer-addresses";
import {taskAction} from "@/server/tasks";
import {officeAction} from "@/server/office";
import { entry } from "@/server/ledger";
import { beginPayment } from "@/server/gateway";
import { central, remoteCustomer } from "@/server/sync";
import { deliveryQuoteWithAddress, type DeliveryQuote } from "@/server/delivery-quote";
import { notices } from "@/server/notices";
import { availableAccounts, canSwitchDemoRequest, switchTestAccount } from "@/server/test-account";
import { courierUpdate, suggestions } from "@/server/delivery";
import { NextResponse } from "next/server";
import { actor, limit, login, logout } from "@/server/session";
import { isDeliveryPoint } from "@/domain/types";
import { apiActionAllowed } from "@/domain/access";
import { profileState } from "@/domain/profile";
import { otp } from "@/server/otp";
import { checkout, change, list } from "@/server/orders";
import { manage } from "@/server/admin";
import { saveFormula, settle } from "@/server/finance";
import { insist } from "@/domain/rules";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ action: string }> },
) {
  try {
    const origin = request.headers.get("origin");
    insist(
      !origin || new URL(origin).host === request.headers.get("host"),
      "مبدأ درخواست نامعتبر",
    );
    const body = await request.json(),
      { action } = await params;
    let result: unknown = { ok: true };
    if (action === "login") result = await login(body.id, body.password || "");
    else if (action === "otp")
      result = await otp(body.phone, body.code, body.scope, body.role);
    else if (action === "logout") await logout();
    else {
      const user = await actor();
      if (!user)
        return NextResponse.json({ error: "ابتدا وارد شوید" }, { status: 401 });
      const demoSwitch = ["test-options", "switch-test"].includes(action);
      if (demoSwitch && !canSwitchDemoRequest(request))
        return NextResponse.json({ error: "تغییر حساب فقط در محیط آزمایشی محلی مجاز است" }, { status: 403 });
      const profile = profileState(user);
      if (!demoSwitch && !profile.complete)
        return NextResponse.json(
          {
            error: "برای ادامه، ابتدا پروفایل خود را تکمیل کنید",
            missing: profile.missing,
          },
          { status: 403 },
        );
      if (!apiActionAllowed(user.role, action))
        return NextResponse.json(
          { error: "این نقش به این بخش دسترسی ندارد" },
          { status: 403 },
        );
      if (action === "neshan-search") {
        const key = process.env.NESHAN_SEARCH_API_KEY?.trim();
        const term = typeof body?.term === "string" ? body.term.trim() : "";
        const center: unknown = body?.center;
        insist(user.role === "customer" && key, "جست‌وجوی نشانی فعال نیست");
        insist(term.length >= 3 && term.length <= 120 && isDeliveryPoint(center), "عبارت یا موقعیت جست‌وجو معتبر نیست");
        await limit("neshan-search:" + user.id, 25);
        const url = new URL("https://api.neshan.org/v3/search");
        url.searchParams.set("q", JSON.stringify({term, center: {latitude: center.lat, longitude: center.lng}}));
        const response = await fetch(url, {headers: {"Api-Key": key}, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6500)}).catch(() => null);
        insist(response?.ok, "جست‌وجوی نشان در دسترس نیست؛ نقطه را روی نقشه انتخاب کنید");
        const data = await response.json() as {items?: {title?: unknown; address?: unknown; location?: {x?: unknown; y?: unknown}}[]};
        const items = (Array.isArray(data.items) ? data.items : []).flatMap((item) => {
          const point = {lat: item?.location?.y, lng: item?.location?.x};
          return isDeliveryPoint(point) && typeof item?.title === "string" ? [{point, title: item.title, address: typeof item.address === "string" ? item.address : ""}] : [];
        }).slice(0, 6);
        return NextResponse.json(items, {headers: {"Cache-Control": "no-store"}});
      }
      if (action === "customer-addresses") {
        insist(user.role === "customer", "فقط مشتری می‌تواند نشانی ذخیره کند");
        await limit("customer-addresses:" + user.id, 40);
        return NextResponse.json(await customerAddresses(user.id, body), {headers: {"Cache-Control": "no-store"}});
      }
      if (action === "delivery-quote") {
        insist(user.role === "customer" && isDeliveryPoint(body?.destination), "مقصد یا حساب مشتری معتبر نیست");
        await limit("delivery-quote:" + user.id, 30);
        result = central() ? await remoteCustomer<DeliveryQuote>(user, action, body) : await deliveryQuoteWithAddress(body.destination);
        return NextResponse.json(result, {headers: {"Cache-Control": "no-store"}});
      }
      if (central())
        insist(
          user.role === "customer" &&
            ["checkout", "orders", "command", "gateway", "notices"].includes(action),
          "عملیات کارکنان فقط در شعبه انجام می‌شود",
        );
      if(user.role==="service")insist(["task","office","notices","test-options","switch-test"].includes(action),"این نقش دسترسی ندارد");
      if(action==="task")result=await taskAction(user,body);
      else if(action==="office")result=await officeAction(user,body);
      else if(action==="test-options") result=(await availableAccounts(request)).map(({id,name,role})=>({id,name,role}));
      else if (action === "switch-test") result = await switchTestAccount(request,body.id);
      else if (action === "ledger") result = await entry(user, body);
      else if (action === "gateway") result = await beginPayment(user, body);
      else if (action === "notices") result = await notices(user);
      else if (action === "routes") result = await suggestions(user);
      else if (action === "shift") result = await courierUpdate(user, body);
      else if (action === "checkout") result = await checkout(user, body);
      else if (action === "orders") result = await list(user, body?.trackingCode);
      else if (action === "command") result = await change(user, body);
      else if (action === "manage") result = await manage(user, body);
      else if (action === "formula")
        await saveFormula(user, body, body.approve === true);
      else if (action === "settle")
        result = await settle(user, body, body.close === true);
      else throw Error("مسیر ناشناخته");
    }
    return NextResponse.json(result ?? { ok: true }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return NextResponse.json(
      {
        error: /[\u0600-\u06FF]/.test(message)
          ? message
          : "عملیات انجام نشد؛ داده‌ها و اتصال را بررسی کنید",
      },
      { status: 400 },
    );
  }
}
