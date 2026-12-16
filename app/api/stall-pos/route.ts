import { actor } from "@/server/session";
import { profileState } from "@/domain/profile";
import { PosError } from "@/domain/stall-pos";
import { peopleOverview, savePerson, removePerson } from "@/server/stall-people";
import { disableCashier, cashierOverview, saveCashier, saveCrossPayment, browsePosReceipt, closePosSession, editPosSale, openPosSession, returnPosSale, lookupPosCustomer, searchPosCustomers, posHistory, posHome, posNextNumber, receivePosPayment, reviewPosSession, savePosSale, savePosSettings, updatePosAddress, updatePosDelivery } from "@/server/stall-pos";
export const runtime = "nodejs";
const json = (value: unknown, status = 200) => Response.json(value, {status, headers: {"Cache-Control": "no-store"}});
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  let valid = false;
  try { const url = new URL(origin ?? ""); valid = /^https?:$/.test(url.protocol) && (origin === new URL(request.url).origin || url.host === host) && request.headers.get("sec-fetch-site") !== "cross-site"; } catch { /* Missing or malformed origin. */ }
  if (!valid || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") ?? "")) return json({error:"درخواست نامعتبر است"}, 403);
  try {
    const user = await actor(true);
    if (!user || !profileState(user).complete || !(user.role === "stall" || (user.role === "customer" && "posCashier" in user && user.posCashier === true))) return json({error:"دسترسی صندوق مجاز نیست"}, 403);
    const reader = request.body?.getReader();
    if (!reader) return json({error:"درخواست خالی است"}, 400);
    let bytes = 0, text = "";
    const decoder = new TextDecoder();
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > 768_000) { await reader.cancel(); return json({error:"درخواست بیش از حد بزرگ است"}, 413); }
      text += decoder.decode(chunk.value, {stream:true});
    }
    let body;
    try { body = JSON.parse(text + decoder.decode()); } catch { return json({error:"درخواست نامعتبر است"}, 400); }
    switch (body?.action) {
      case "sale": return json(await savePosSale(user, body.data));
      case "edit": return json(await editPosSale(user, body.data));
      case "return": return json(await returnPosSale(user, body.data));
      case "customer": return json(await lookupPosCustomer(user, body.data));
      case "customer-search": return json(await searchPosCustomers(user, body.data));
      case "customer-address": return json(await updatePosAddress(user, body.data));
      case "update-delivery": return json(await updatePosDelivery(user, body.data));
      case "receive": return json(await receivePosPayment(user, body.data));
      case "cashiers": return json(await cashierOverview(user));
      case "cashier-save": return json(await saveCashier(user, body.data));
      case "cashier-disable": return json(await disableCashier(user, body.data));
      case "people": return json(await peopleOverview(user));
      case "person-save": return json(await savePerson(user, body.data));
      case "person-remove": return json(await removePerson(user, body.data));
      case "cross-payment": return json(await saveCrossPayment(user, body.data));
      case "settings": return json(await savePosSettings(user, body.data));
      case "history": return json(await posHistory(user, body.data));
      case "browse": return json(await browsePosReceipt(user, body.data));
      case "open-session": return json(await openPosSession(user, body.data));
      case "review-session": return json(await reviewPosSession(user, body.data));
      case "close-session": return json(await closePosSession(user, body.data));
      case "next-number": return json(await posNextNumber(user));
      case "menu": return json(await posHome(user));
      default: return json({error:"عملیات نامعتبر است"}, 400);
    }
  } catch (e) {
    if (e instanceof PosError) return json({error:e.message}, 400);
    return json({error:"خطای صندوق؛ عملیات را دوباره بررسی کنید"}, 500);
  }
}
