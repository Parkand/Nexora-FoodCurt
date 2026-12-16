import { actor } from "@/server/session";
import { db } from "@/server/db";
import { encodeImage } from "@/server/media";
import { insist } from "@/domain/rules";
import { profileState } from "@/domain/profile";
import { testLanding } from "@/domain/test-accounts";

export async function POST(request: Request) {
  try {
    const user = await actor(true);
    if (!user)
      return Response.json({ error: "ابتدا وارد شوید" }, { status: 401 });
    const cashier = "posCashier" in user && user.posCashier === true;
    const origin = request.headers.get("origin");
    insist(
      !origin || new URL(origin).host === request.headers.get("host"),
      "مبدأ نامعتبر",
    );
    insist(
      Number(request.headers.get("content-length")) <= 5500000,
      "فایل بیش از حد بزرگ است",
    );
    const form = await request.formData(),
      name = String(form.get("name") || "").trim(),
      email = String(form.get("email") || "").trim(),
      bio = String(form.get("bio") || "").trim();
    insist(
      name.length > 0 &&
        name.length <= 80 &&
        bio.length <= 500 &&
        email.length <= 180 &&
        (!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)),
      "نام، ایمیل یا توضیحات معتبر نیست",
    );
    const firstName = String(form.get("firstName") ?? user.firstName ?? "").trim(),
      lastName = String(form.get("lastName") ?? user.lastName ?? "").trim(),
      contactPhone = String(form.get("contactPhone") ?? user.contactPhone ?? "")
        .trim()
        .replace(/[۰-۹]/g, (char) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(char)))
        .replace(/[ ()-]/g, "");
    insist(
      firstName.length <= 60 &&
        lastName.length <= 80 &&
        (!contactPhone || /^\+?\d{7,15}$/.test(contactPhone)),
      "نام یا شماره تماس معتبر نیست",
    );
    const patch: {
      name: string;
      email: string;
      bio: string;
      firstName: string;
      lastName: string;
      contactPhone: string;
      avatar?: string;
    } = { name, email, bio, firstName, lastName, contactPhone };
    const file = form.get("image");
    if (file instanceof File && file.size) patch.avatar = await encodeImage(file);
    else if (form.has("remove")) patch.avatar = "";
    const result = await db.query(
      `UPDATE accounts SET data=data || $1::jsonb WHERE id=$2 AND (NOT $3::boolean OR (
        data->>'role'='pos-cashier' AND COALESCE(data->>'disabledAt','')='' AND EXISTS (
          SELECT 1 FROM stall_pos_cashiers m WHERE m.account_id=accounts.id AND m.active
        )
      ))`,
      [JSON.stringify(patch), user.id, cashier],
    );
    if (cashier && result.rowCount !== 1)
      return Response.json({ error: "دسترسی صندوقدار فعال نیست" }, { status: 403 });
    const state = profileState(Object.assign(user, patch));
    return Response.json({
      ok: true,
      complete: state.complete,
      missing: state.missing,
      phoneRegistered: state.phoneRegistered,
      next: cashier ? "/stall-pos" : testLanding[user.role],
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    return Response.json(
      { error: /[آ-ی]/.test(message) ? message : "ذخیره پروفایل انجام نشد" },
      { status: 400 },
    );
  }
}
