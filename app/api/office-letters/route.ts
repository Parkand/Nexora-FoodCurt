import {actor} from "@/server/session";
import {officeAction, officeImage} from "@/server/office";
import {officeForm, prepareOfficeImages} from "@/server/office-images";
import {profileState} from "@/domain/profile";
import {staffRoles} from "@/domain/office";

export const runtime = "nodejs";
const headers = {"Cache-Control": "private, no-store"};
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const denied = () => Response.json({error: "مجوز دسترسی ندارید"}, {status: 403, headers});
const missing = () => new Response(null, {status: 404, headers});

export async function POST(request: Request) {
  try {
    const user = await actor();
    if (!user || user.role !== "manager" || !profileState(user).complete || process.env.NODE_ROLE === "central") return denied();
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).host !== request.headers.get("host")) return denied();
    const form = await officeForm(request);
    const details = form.get("letter");
    if (typeof details !== "string" || details.length > 60_000) throw Error("اطلاعات نامه نامعتبر است");
    const input = JSON.parse(details) as Record<string, unknown> | null;
    if (!input || (input.action !== "draft" && input.action !== "send")) throw Error("عملیات نامه نامعتبر است");
    const result = await officeAction(user, input, {keep: input.attachmentIds, added: await prepareOfficeImages(form.getAll("images"))});
    return Response.json(result, {headers});
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return Response.json({error: /[\u0600-\u06ff]/.test(message) ? message : "ثبت نامه یا پیوست‌ها انجام نشد"}, {status: 400, headers});
  }
}

export async function GET(request: Request) {
  const user = await actor();
  if (!user || !staffRoles.some(role => role === user.role) || !profileState(user).complete || process.env.NODE_ROLE === "central") return missing();
  const params = new URL(request.url).searchParams;
  const letter = params.get("letter") || "", image = params.get("image") || "";
  if (!uuid.test(letter) || !uuid.test(image)) return missing();
  const data = await officeImage(user, letter, image);
  if (!data) return missing();
  return new Response(data, {headers: {...headers, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff"}});
}
