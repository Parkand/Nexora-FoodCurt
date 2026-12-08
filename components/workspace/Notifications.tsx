"use client";
import { useEffect, useState } from "react";
import { post } from "../shared/client";
export default function Notifications() {
  const [rows, update] = useState<
    { id: number; message: string; href:string; at: string }[]
  >([]);
  useEffect(() => {
    let live = true;
    const read = () =>
      post<typeof rows>("notices", {})
        .then((result) => {
          if (live) update(result);
        })
        .catch(() => {});
    void read();
    const timer = setInterval(read, 10000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, []);
  return rows.length ? (
    <details className="panel">
      <summary>اعلان‌های اخیر ({rows.length.toLocaleString("fa-IR")})</summary>
      {rows.map((row) => (
        <a className="ticket notice-link" key={row.id} href={row.href}>
          {row.message} · {new Date(row.at).toLocaleTimeString("fa-IR")}
        </a>
      ))}
    </details>
  ) : null;
}
