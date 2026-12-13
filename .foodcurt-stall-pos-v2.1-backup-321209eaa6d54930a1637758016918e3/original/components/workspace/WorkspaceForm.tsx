"use client";
import Link from "next/link";
import type { Actor } from "@/domain/types";
import { navigation } from "@/domain/navigation";
export default function WorkspaceForm({ user }: { user: Actor }) {
  const items = navigation(user).filter((item) => item.href !== "/workspace");
  return (
    <>
      {items.length ? (
        <div className="tiles">
          {items.map(({ href, title, detail: subtitle }) => (
            <Link key={href} href={href} className="tile" target={href === "/stall-pos" ? "_blank" : undefined} rel={href === "/stall-pos" ? "noopener noreferrer" : undefined}>
              <b>{title} ←</b>
              <small>{subtitle}</small>
            </Link>
          ))}
        </div>
      ) : (
        <p className="panel">
          هنوز دسترسی عملیاتی برای این نقش تعریف نشده است. اعلان‌های شخصی از
          زنگ بالای صفحه در دسترس است.
        </p>
      )}
    </>
  );
}
