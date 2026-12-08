import { authorizePeer, acceptBatch } from "@/server/sync";
export async function POST(request: Request) {
  try {
    authorizePeer(request);
    const { events, snapshot } = await request.json();
    return Response.json(await acceptBatch(events, snapshot));
  } catch {
    return Response.json(
      { error: "شکاف نسخه یا ارتباط نامعتبر؛ ارسال مجدد لازم است" },
      { status: 409 },
    );
  }
}
