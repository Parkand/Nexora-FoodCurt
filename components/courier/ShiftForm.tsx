"use client";
import { useEffect, useState } from "react";
import { post, msg } from "../shared/client";
import type { Shift } from "@/server/delivery";
export default function ShiftForm({ initial }: { initial: Shift | null }) {
  const [active, setActive] = useState(!!initial?.active),
    [loc, allow] = useState(false),
    [status, show] = useState("");
  useEffect(() => {
    if (!active || !loc) return;
    let watch: number | undefined;
    function stop() {
      if (watch !== undefined) navigator.geolocation.clearWatch(watch);
      watch = undefined;
    }
    function start() {
      stop();
      if (document.visibilityState !== "visible") return;
      watch = navigator.geolocation.watchPosition(
        async ({ coords }) => {
          if (document.visibilityState !== "visible") return;
          try {
            await post("shift", {
              lat: coords.latitude,
              lng: coords.longitude,
              accuracy: coords.accuracy,
            });
            show("موقعیت به‌روز شد");
          } catch (error) {
            show(msg(error));
          }
        },
        () => show("موقعیت در دسترس نیست"),
      );
    }
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", start);
    };
  }, [active, loc]);
  return (
    <section className="panel">
      <div className="row">
        <button
          className="action"
          onClick={async () => {
            try {
              await post("shift", { active: !active });
              setActive(!active);
              allow(false);
            } catch (error) {
              show(msg(error));
            }
          }}
        >
          {active ? "پایان شیفت" : "شروع شیفت"}
        </button>
        {active && (
          <button className="action" onClick={() => allow(!loc)}>
            {loc ? "توقف موقعیت‌یابی" : "اجازه ثبت موقعیت"}
          </button>
        )}
        <small>{status || "هنگام توقف از این پنل استفاده کنید."}</small>
      </div>
    </section>
  );
}
