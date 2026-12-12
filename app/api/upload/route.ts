import { actor } from "@/server/session";
import { profileState } from "@/domain/profile";
import { upload } from "@/server/media";
export async function POST(request: Request) {
  try {
    const user = await actor();
    if (
      !user ||
      !["stall", "manager"].includes(user.role) ||
      !profileState(user).complete ||
      process.env.NODE_ROLE === "central"
    )
      return Response.json({ error: "مجوز ندارید" }, { status: 403 });
    const origin = request.headers.get("origin");
    if (
      !origin ||
      new URL(origin).host !== request.headers.get("host") ||
      Number(request.headers.get("content-length")) > 5500000
    )
      return Response.json({ error: "درخواست تصویر نامعتبر" }, { status: 400 });
    const file = (await request.formData()).get("file");
    if (!(file instanceof File)) throw Error();
    return Response.json({ url: await upload(user, file) });
  } catch {
    return Response.json(
      {
        error:
          "تصویر معتبر با فرمت JPEG، PNG یا WebP و حجم زیر پنج مگابایت انتخاب کنید",
      },
      { status: 400 },
    );
  }
}
