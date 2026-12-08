"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { post } from "../shared/client";
import type { Actor } from "@/domain/types";
const routes = [
  ["/", "منو و سفارش", "مشاهده غذا و ثبت سفارش", "all"],
  [
    "/tracking",
    "پیگیری سفارش",
    "وضعیت زنده سفارش‌های من",
    "customer,manager,operations",
  ],
  [
    "/operations",
    "مرکز عملیات",
    "پایش فیش‌ها، پرداخت و تحویل",
    "operations,manager",
  ],
  ["/kitchen", "صف آشپزخانه", "تأیید فیش، پخت و بسته‌بندی", "stall"],
  [
    "/stall-menu",
    "مدیریت منو",
    "قیمت، موجودی و زمان آماده‌سازی",
    "stall,manager",
  ],
  ["/courier", "مأموریت‌های پیک", "دریافت بسته و تحویل", "courier"],
  [
    "/admin",
    "مدیریت غرفه‌ها",
    "امتیاز، عضویت، تعلیق و مجوزها",
    "manager,operations",
  ],
  ["/finance", "فرمول‌های مالی", "تنظیم، شبیه‌سازی و تصویب", "finance,manager"],
  [
    "/statements",
    "صورت‌حساب دوره",
    "سهم هزینه و مانده تسویه",
    "finance,manager,stall",
  ],
];
export default function WorkspaceForm({ user }: { user: Actor }) {
  const router = useRouter();
  return (
    <>
      <div className="tiles">
        {routes
          .filter(
            (route) =>
              route[3] === "all" || route[3].split(",").includes(user.role),
          )
          .map(([href, title, subtitle]) => (
            <Link key={href} href={href} className="tile">
              <b>{title} ←</b>
              <small>{subtitle}</small>
            </Link>
          ))}
      </div>
      <form
        style={{ marginTop: 20 }}
        onSubmit={async (event) => {
          event.preventDefault();
          await post("logout", {});
          router.push("/login");
          router.refresh();
        }}
      >
        <button className="action">خروج از حساب</button>
      </form>
    </>
  );
}
