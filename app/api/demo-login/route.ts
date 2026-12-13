import { canSwitchDemoRequest, switchTestAccount } from "@/server/test-account";

const headers = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const expectedOrigin = `${new URL(request.url).protocol}//${request.headers.get("host")}`;
  if (!canSwitchDemoRequest(request) || origin !== expectedOrigin || request.headers.get("sec-fetch-site") === "cross-site") {
    return Response.json({ error: "ورود آزمایشی فقط روی همین رایانه مجاز است" }, { status: 403, headers });
  }
  try {
    const body = await request.json();
    return Response.json(await switchTestAccount(request, body?.id, true), { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return Response.json({ error: /[\u0600-\u06FF]/.test(message) ? message : "ورود آزمایشی انجام نشد" }, { status: 400, headers });
  }
}
