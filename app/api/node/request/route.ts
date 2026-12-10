import { deliveryQuoteWithAddress } from "@/server/delivery-quote";
import { beginPayment } from "@/server/gateway";
import { authorizePeer, central } from "@/server/sync";
import { checkout, change, list } from "@/server/orders";
import { insist, mobile } from "@/domain/rules";
import type { Actor } from "@/domain/types";
export async function POST(request: Request) {
  try {
    authorizePeer(request);
    insist(!central(), "گره محلی لازم است");
    const { phone, operation, body } = await request.json();
    const verified = mobile(phone),
      user: Actor = {
        role: "customer",
        id: "phone:" + verified,
        phone: verified,
        name: "مشتری",
      };
    if (operation === "gateway")
      return Response.json(await beginPayment(user, body));
    if (operation === "delivery-quote")
      return Response.json(await deliveryQuoteWithAddress(body?.destination), {headers:{"Cache-Control":"no-store"}});
    if (operation === "checkout")
      return Response.json(await checkout(user, body));
    if (operation === "orders") return Response.json(await list(user, body?.trackingCode));
    if (operation === "command" && body.action === "cancel-request")
      return Response.json(await change(user, body));
    throw Error("عملیات مشتری مجاز نیست");
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return Response.json(
      {
        error: /[\u0600-\u06ff]/.test(message)
          ? message
          : "درخواست شعبه ناموفق بود",
      },
      { status: 400 },
    );
  }
}
