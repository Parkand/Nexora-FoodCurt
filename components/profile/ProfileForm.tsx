"use client";
import { toast } from "../shared/client";
import { useRouter } from "next/navigation";
import type { Actor } from "@/domain/types";
import type { ProfileState } from "@/domain/profile";
import ActionForm from "../shared/ActionForm";
import { roleNames } from "@/domain/test-accounts";

export default function ProfileForm({
  user,
  state,
  cashier = false,
}: {
  user: Actor;
  state: ProfileState;
  cashier?: boolean;
}) {
  const router = useRouter();
  const nameLabel = user.role === "stall" ? "نام غرفه" : "نام نمایشی";
  return (
    <div className="narrow">
      <ActionForm
        label="ذخیره پروفایل"
        submit={async (form) => {
          const result = await fetch("/api/profile", {
            method: "POST",
            body: form,
          });
          const data = await result.json();
          if (!result.ok) throw Error(data.error);
          toast("پروفایل ذخیره شد");
          if (cashier) router.refresh();
          else if (!state.complete && data.complete)
            window.location.assign(data.next || "/workspace");
        }}
      >
        <div className="profile-card">
          {user.avatar && (
            <img className="avatar hero-avatar" alt="تصویر فعلی" src={user.avatar} />
          )}
          <div>
            <b>{user.name}</b>
            <small>
              {cashier ? "صندوقدار" : roleNames[user.role]} {user.phone && " · " + user.phone}
            </small>
          </div>
        </div>
        {state.isStaff && !state.optional && !state.phoneRegistered && (
          <p role="alert">
            شمارهٔ موبایل ورود شما هنوز ثبت نشده است. ثبت یا تغییر آن فقط از
            طریق مدیر مجموعه انجام می‌شود.
          </p>
        )}
        <div className="field-grid">
          <label>
            نام
            <input
              name="firstName"
              maxLength={60}
              required={state.isStaff && !state.optional}
              defaultValue={user.firstName}
            />
          </label>
          <label>
            نام خانوادگی
            <input
              name="lastName"
              maxLength={80}
              required={state.isStaff && !state.optional}
              defaultValue={user.lastName}
            />
          </label>
        </div>
        <label>
          شماره تماس (اختیاری)
          <input
            type="tel"
            name="contactPhone"
            dir="ltr"
            maxLength={20}
            defaultValue={user.contactPhone ?? user.phone}
          />
        </label>
        <label>
          {nameLabel}
          <input name="name" maxLength={80} required defaultValue={user.name} />
        </label>
        <label>
          ایمیل تماس
          <input type="email" name="email" dir="ltr" defaultValue={user.email} />
        </label>
        <label>
          درباره من
          <textarea name="bio" maxLength={500} defaultValue={user.bio} />
        </label>
        <label>
          عکس پروفایل (حداکثر ۵ مگابایت)
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            name="image"
          />
        </label>
        {user.avatar && (
          <label>
            <span>
              <input type="checkbox" name="remove" /> حذف عکس فعلی
            </span>
          </label>
        )}
      </ActionForm>
    </div>
  );
}
