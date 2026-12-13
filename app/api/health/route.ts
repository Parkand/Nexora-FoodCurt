import { actor } from "@/server/session";
import { profileState } from "@/domain/profile";
import { isGroup } from "@/domain/health";
import { HealthError, healthMutation, maxPhotoBytes, maxVisitPhotos, readHealthImage } from "@/server/health";

async function session() {
  const user = await actor();
  return user && isGroup(user.role) && !user.disabledAt && profileState(user).complete ? user : null;
}
const denied = () => Response.json({ message: "دسترسی مجاز نیست." }, { status: 403 });
export async function GET(request: Request) {
  const user = await session();
  if (!user) return denied();
  const bytes = await readHealthImage(user, new URL(request.url).searchParams.get("image") ?? "");
  return bytes ? new Response(new Uint8Array(bytes), { headers: { "Content-Type": "image/webp", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } }) : new Response(null, { status: 404 });
}
export async function POST(request: Request) {
  const user = await session();
  if (!user || request.headers.get("x-foodcurt-request") !== "health" || request.headers.get("sec-fetch-site") === "cross-site") return denied();
  try {
    const contentType = request.headers.get("content-type") ?? "";
    const multipart = contentType.startsWith("multipart/form-data;");
    if (!multipart && !contentType.startsWith("application/json")) return Response.json({ message: "قالب درخواست نامعتبر است." }, { status: 415 });
    const limit = 350_000 + (multipart ? maxPhotoBytes * maxVisitPhotos : 0);
    const reader = request.body?.getReader();
    if (!reader) throw new HealthError("درخواست خالی است.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const piece = await reader.read();
      if (piece.done) break;
      total += piece.value.byteLength;
      if (total > limit) { await reader.cancel(); throw new HealthError("حجم درخواست بیشتر از حد مجاز است.", 413); }
      chunks.push(piece.value);
    }
    const body = new Response(new Uint8Array(Buffer.concat(chunks)), { headers: { "Content-Type": contentType } });
    const files = new Map<string, File>();
    let input: unknown;
    if (multipart) {
      const form = await body.formData();
      input = JSON.parse(String(form.get("payload")));
      for (const [name, value] of form) {
        if (name === "payload" && typeof value === "string") continue;
        if (typeof value === "string" || files.has(name)) throw new HealthError("پیوست معتبر نیست.");
        files.set(name, value);
      }
    } else input = await body.json();
    return Response.json(await healthMutation(user, input, files));
  } catch (error) {
    if (error instanceof HealthError) return Response.json({ message: error.message }, { status: error.status });
    if (error instanceof SyntaxError || error instanceof TypeError) return Response.json({ message: "درخواست قابل پردازش نیست." }, { status: 400 });
    console.error("health mutation failed", error);
    return Response.json({ message: "ذخیره انجام نشد. دوباره تلاش کنید." }, { status: 500 });
  }
}
