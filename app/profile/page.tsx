import { actor } from "@/server/session";
import Link from "next/link";
import { redirect } from "next/navigation";
import { profileFieldLabels, profileState } from "@/domain/profile";
import Title from "@/components/shared/PageTitle";
import ProfileForm from "@/components/profile/ProfileForm";

export default async function Page() {
  const user = await actor(true);
  if (!user) redirect("/login");
  const cashier = "posCashier" in user && user.posCashier === true;
  const state = profileState(user);
  return (
    <>
      <Title tag="MY PROFILE" title="پروفایل من" />
      {!state.complete && (
        <div className="panel narrow" role="status">
          <b>تکمیل پروفایل الزامی است</b>
          <p>
            برای دسترسی به پنل، این موارد را کامل کنید:{" "}
            {state.missing
              .map((field) => profileFieldLabels[field])
              .join("، ")}
          </p>
          {!state.phoneRegistered && (
            <p role="alert">
              شمارهٔ موبایل ورود شما هنوز توسط مدیر ثبت نشده است. ثبت یا تغییر
              آن فقط از طریق مدیر مجموعه انجام می‌شود.
            </p>
          )}
        </div>
      )}
      {cashier && <p className="narrow"><Link href="/stall-pos" className="action">بازگشت به صندوق</Link></p>}
      <ProfileForm user={user} state={state} cashier={cashier} />
    </>
  );
}
