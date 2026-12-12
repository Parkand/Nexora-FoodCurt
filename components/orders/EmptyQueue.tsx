import type { Role } from "@/domain/types";

const hints: Partial<Record<Role, string>> = {
  manager: "سفارش‌های تازه پس از ثبت در مرکز عملیات همین‌جا نمایش داده می‌شوند.",
  operations: "سفارش‌های تازه پس از ثبت در مرکز عملیات همین‌جا نمایش داده می‌شوند.",
  stall: "با ثبت سفارش تازه برای غرفهٔ شما، فاکتور همین‌جا نمایش داده می‌شود.",
  courier: "وقتی مأموریتی به شما تخصیص یابد، همین‌جا نمایش داده می‌شود.",
};

function QueueArt() {
  return <svg className="empty-art" viewBox="0 0 128 96" aria-hidden="true" focusable="false"
    fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="22" y="26" width="84" height="58" rx="10" />
    <path d="M36 44h56M36 58h38" />
    <path d="M46 72h20" />
    <path d="M98 20v-6M106 26h6M94 14h6" />
  </svg>;
}

export default function EmptyQueue({ variant, role, query, onClear }: {
  variant: "none" | "filter" | "role";
  role: Role;
  query?: string;
  onClear?: () => void;
}) {
  if (variant === "role") return <section className="empty" role="status">
    <QueueArt />
    <h2>این صف برای نقش شما فعال نیست</h2>
    <p>برای دیدن سفارش‌ها یا مأموریت‌ها، از میز کار صفحهٔ مربوط به نقش خود را باز کنید.</p>
  </section>;

  if (variant === "filter") return <section className="empty" role="status">
    <QueueArt />
    <h2>نتیجهٔ فیلتر خالی است</h2>
    <p>فاکتوری با کد «{query}» پیدا نشد. کد دیگری را جستجو کنید یا فیلتر را پاک کنید.</p>
    {onClear && <button type="button" className="action empty-action" onClick={onClear}>پاک کردن فیلتر</button>}
  </section>;

  return <section className="empty" role="status">
    <QueueArt />
    <h2>هنوز فاکتوری ثبت نشده است</h2>
    <p>{hints[role] ?? "به‌محض ثبت سفارش تازه، فاکتور همین‌جا نمایش داده می‌شود."}</p>
  </section>;
}
