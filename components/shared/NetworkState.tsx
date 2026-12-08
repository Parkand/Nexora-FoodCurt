"use client";
import { useEffect, useState } from "react";
export default function NetworkState() {
  const [online, set] = useState(true);
  useEffect(() => {
    const refresh = () => set(navigator.onLine);
    refresh();
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    return () => {
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
  return online ? null : (
    <div className="alert" role="status">
      ارتباط این دستگاه قطع است. وضعیت پرداخت و سفارش هنوز تأیید نشده است.
    </div>
  );
}
