import { timingSafeEqual } from "node:crypto";
import { hash } from "@/server/db";
import { runtimeHealth } from "@/server/runtime-health";

const headers = {
  "Cache-Control": "private, no-store",
  "Content-Type": "application/json; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
};

function sameToken(expected: string, supplied: string) {
  const a = Buffer.from(hash(expected), "hex");
  const b = Buffer.from(hash(supplied), "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

function allowed(request: Request) {
  const token = process.env.OPS_HEALTH_TOKEN?.trim();
  if (token) {
    const bearer =
      request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ??
      request.headers.get("x-ops-health-token") ??
      "";
    return sameToken(token, bearer);
  }
  const host = request.headers.get("host") ?? "";
  return /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
}

export async function GET(request: Request) {
  if (!allowed(request))
    return Response.json({ ok: false, error: "forbidden" }, { status: 403, headers });
  const health = await runtimeHealth();
  return Response.json(health, {
    status: health.ok ? 200 : 503,
    headers,
  });
}
