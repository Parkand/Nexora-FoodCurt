import { central, peer } from "@/server/sync";
import { reconcile } from "@/server/gateway";
import { limit } from "@/server/session";
export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("intent") || "";
    await limit("verify:" + id, 40);
    const result = central()
      ? await peer<{ status: string }>("/api/node/verify", { id })
      : await reconcile(id);
    return new Response(
      result.status === "verified"
        ? "پرداخت تأیید شد. برای مشاهده سفارش به صفحه پیگیری برگردید."
        : "پرداخت در انتظار تطبیق است. دوباره پرداخت نکنید.",
      {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "cache-control": "no-store",
        },
      },
    );
  } catch {
    return new Response(
      "نتیجه هنوز قابل تأیید نیست. دوباره پرداخت نکنید؛ از پیگیری سفارش استفاده کنید.",
      { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } },
    );
  }
}
