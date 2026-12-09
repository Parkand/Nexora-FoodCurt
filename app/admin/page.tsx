import Link from "next/link";
import Title from "@/components/shared/PageTitle";
import AdminForm from "@/components/admin/AdminForm";
import { requireRole, directory } from "@/server/workspace";
import { objects } from "@/server/db";
import type { Stall, Settings } from "@/domain/types";
import { canDecide } from "@/domain/rules";
export default async function Page() {
  const user = await requireRole(["manager", "operations"]);
  if (!canDecide(user))
    return (
      <p className="empty">مدیر هنوز مجوز تصمیم‌گیری را به شما نداده است.</p>
    );
  const [stalls, staff, settings] = await Promise.all([
    objects<Stall>("stall"),
    directory(),
    objects<Settings>("settings"),
  ]);
  return (
    <>
      <Title tag="STALL MANAGEMENT" title="مدیریت غرفه‌ها" />
      {user.role === "manager" && <Link className="btn" href="/admin/location">موقعیت فودکورت</Link>}
      <div className="admin-console"><AdminForm {...{ user, stalls:stalls.filter(stall=>!stall.archivedAt), staff, settings: settings[0] }} /></div>
    </>
  );
}
