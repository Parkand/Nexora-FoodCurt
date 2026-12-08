import { authorizePeer, central } from "@/server/sync";
import { reconcile } from "@/server/gateway";
export async function POST(request: Request) {
  try {
    authorizePeer(request);
    if (central()) throw Error();
    const { id } = await request.json();
    return Response.json(await reconcile(id));
  } catch {
    return Response.json({ error: "پاسخ بانکی تأیید نشد" }, { status: 400 });
  }
}
