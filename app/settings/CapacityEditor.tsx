"use client";

import { useActionState } from "react";
import { number } from "@/components/shared/client";

export type CapacityState = { capacity: number; message?: string; error?: boolean };

export default function CapacityEditor({ saved, save }: {
  saved: number;
  save: (previous: CapacityState, form: FormData) => Promise<CapacityState>;
}) {
  const [state, action, pending] = useActionState(save, { capacity: saved });
  return <form action={action} className="form">
    <p id="capacity-help">تعداد جایگاه‌های فیزیکی فودکورت. جایگاه پُر را نمی‌توان حذف کرد؛ ابتدا غرفه را منتقل یا بایگانی کنید. غرفهٔ غیرفعال تا بایگانی‌نشدن، جایگاه را اشغال می‌کند.</p>
    <label>تعداد جایگاه‌ها
      <input name="capacity" type="number" inputMode="numeric" min={0} max={1000} step={1} required defaultValue={state.capacity} aria-describedby="capacity-help" disabled={pending} />
    </label>
    <button className="btn" disabled={pending}>{pending ? "در حال ذخیره…" : "ذخیره ظرفیت مجموعه"}</button>
    <small>مقدار ذخیره‌شده: {number(state.capacity)} جایگاه</small>
    {state.message && <p role={state.error ? "alert" : "status"} className={state.error ? "alert" : undefined}>{state.message}</p>}
  </form>;
}
