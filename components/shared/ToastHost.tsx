"use client";

import { useEffect, useState } from "react";
import {usePathname} from "next/navigation";

type Notice = { message: string; error: boolean; scope?: string };

export default function ToastHost({ scope, className }: { scope?: string; className?: string }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const path=usePathname();
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const show = (event: Event) => {
      const detail = (event as CustomEvent<Notice>).detail;
      if (detail.scope !== scope) return;
      clearTimeout(timer);
      setNotice(detail);
      timer = setTimeout(() => setNotice(null), 4500);
    };
    window.addEventListener("nx-toast", show);
    return () => { window.removeEventListener("nx-toast", show); clearTimeout(timer); };
  }, [scope]);
  return <div className={className ? `toast-host ${className}` : "toast-host"} aria-live="polite" aria-atomic="true">
    {notice && <div data-error={notice.error}><span>{notice.message} {notice.error&&<a style={{textDecoration:"underline"}} href={path.startsWith("/help")?"/help":path==="/"?"/help/menu":"/help"+path} target="_blank" rel="noopener noreferrer">راهنمای رفع مشکل</a>}</span><button type="button" aria-label="بستن پیام" onClick={() => setNotice(null)}>×</button></div>}
  </div>;
}
