"use client";
import { useActionState } from "react";
import type { Role } from "@/domain/types";
import { roleNames } from "@/domain/test-accounts";

export type StaffPhoneState = { message?: string; error?: boolean };

export type StaffPhoneRow = {
  id: string;
  name: string;
  role: Role;
  phone: string;
  complete: boolean;
};

function StaffPhoneForm({
  row,
  save,
}: {
  row: StaffPhoneRow;
  save: (
    previous: StaffPhoneState,
    form: FormData,
  ) => Promise<StaffPhoneState>;
}) {
  const [state, action, pending] = useActionState(save, {});
  return (
    <form action={action} className="form">
      <input type="hidden" name="id" value={row.id} />
      <div className="spread">
        <b>{row.name}</b>
        <small>
          {roleNames[row.role]} · {row.complete ? "پروفایل کامل" : "پروفایل ناقص"}
        </small>
      </div>
      <label>
        شمارهٔ موبایل ورود
        <input
          name="phone"
          type="tel"
          dir="ltr"
          inputMode="tel"
          maxLength={20}
          placeholder="0912…"
          defaultValue={row.phone}
        />
      </label>
      <button className="btn" disabled={pending}>
        {pending
          ? "در حال ذخیره…"
          : row.phone
            ? "تغییر شماره"
            : "ثبت شماره"}
      </button>
      {state.message && (
        <p role={state.error ? "alert" : "status"}>{state.message}</p>
      )}
    </form>
  );
}

export default function StaffPhones({
  staff,
  save,
}: {
  staff: StaffPhoneRow[];
  save: (
    previous: StaffPhoneState,
    form: FormData,
  ) => Promise<StaffPhoneState>;
}) {
  return (
    <div className="stack">
      <p>
        شمارهٔ ورود همکار را ثبت یا تغییر دهید. ترکیب شمارهٔ نرمال‌شده و نقش
        باید یکتا باشد. برای حذف شماره، فیلد را خالی ذخیره کنید. تغییر شماره
        رمز عبور را تغییر نمی‌دهد.
      </p>
      {staff.map((row) => (
        <StaffPhoneForm key={row.id} row={row} save={save} />
      ))}
      {!staff.length && <p>حساب همکاری برای ثبت شماره وجود ندارد.</p>}
    </div>
  );
}
