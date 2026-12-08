"use client";
import { useState } from "react";
import type { suggestions } from "@/server/delivery";
import { post, msg, number } from "../shared/client";
export default function DispatchView() {
  const [result, show] = useState<Awaited<
      ReturnType<typeof suggestions>
    > | null>(null),
    [error, fail] = useState("");
  return (
    <section className="panel">
      <div className="spread">
        <h2>پیشنهاد مسیر ارسال</h2>
        <button
          className="action"
          onClick={async () => {
            try {
              show(await post("routes", {}));
              fail("");
            } catch (error) {
              fail(msg(error));
            }
          }}
        >
          مقایسه گزینه‌ها
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          {result.simulated && (
            <span className="pill">زمان‌های مسیر شبیه‌سازی‌شده</span>
          )}
          {result.shifts.map((shift) => (
            <p key={shift.id}>
              {shift.id} · {shift.active ? "در شیفت" : "خارج از شیفت"} ·{" "}
              {shift.fresh ? "موقعیت تازه" : "موقعیت نامطمئن"}
            </p>
          ))}
          {result.routes.map((route, index) => (
            <p key={index}>
              {route.ids
                .map(
                  (id, i) =>
                    result.stops.find((stop) => stop.id === id)?.code +
                    " (" +
                    new Date(route.eta[i]).toLocaleTimeString("fa-IR") +
                    ")",
                )
                .join(" ← ")}{" "}
              · تأخیر {number(Math.ceil(route.late / 60000))} دقیقه
            </p>
          ))}
          {!result.routes.length && (
            <p>مسیر قابل مقایسه نیست؛ سفارش آماده را در صف بررسی کنید.</p>
          )}
        </>
      )}
    </section>
  );
}
