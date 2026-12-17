"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen } from "lucide-react";
import HelpButton from "@/components/help/HelpButton";
import { useEffect, useState } from "react";
import {
  CalendarClock,
  ExternalLink,
  Moon,
  Sun,
  ShoppingBag,
  Utensils,
  ClipboardList,
  UserRound,
} from "lucide-react";
import { useBasket } from "./BasketProvider";
import { number } from "./client";
import type {Actor} from "@/domain/types";
import {roleNames} from "@/domain/test-accounts";
import AccountMenu from "./AccountMenu";
import NotificationBell from "./NotificationBell";
import TestAccountSwitcher from "./TestAccountSwitcher";
import styles from "./HeaderClock.module.css";

const clockDate = new Intl.DateTimeFormat("fa-IR-u-ca-persian", {timeZone:"Asia/Tehran", dateStyle:"medium"});
const clockTime = new Intl.DateTimeFormat("fa-IR", {timeZone:"Asia/Tehran", hour:"2-digit", minute:"2-digit", second:"2-digit", hourCycle:"h23"});
function HeaderClock() {
  const [now,setNow] = useState<Date|null>(null);
  useEffect(()=>{
    const tick = () => setNow(new Date());
    tick();
    const timer = window.setInterval(tick,1000);
    document.addEventListener("visibilitychange",tick);
    return ()=>{window.clearInterval(timer);document.removeEventListener("visibilitychange",tick);};
  },[]);
  return <time className={styles.clock} dateTime={now?.toISOString()} title="تاریخ و ساعت تهران">
    <CalendarClock size={19} aria-hidden="true"/>
    <span><span>{now?clockDate.format(now):"—"}</span><bdi>{now?clockTime.format(now):"—"}</bdi></span>
  </time>;
}
export function Brand({href="/"}: {href?: string} = {}) {
  return (
    <Link href={href} className="brand">
      <span className="monogram">
        N<span>✦</span>
      </span>
      <span>
        <strong>نکسورا</strong>
        <small>NEXORA FOOD HALL</small>
      </span>
    </Link>
  );
}
export default function Header({user,demo,kiosk=false,preview=false,cashier=false}:{user:Actor|null;demo:boolean;kiosk?:boolean;preview?:boolean;cashier?:boolean}) {
  const role=user?.role;
  const path = usePathname(),
    cart = useBasket(),
    [dark, setDark] = useState(false);
  useEffect(() => {
    const night = localStorage.getItem("nx-theme") === "dark";
    setDark(night);
    document.documentElement.dataset.theme = night ? "dark" : "light";
  }, []);
  return (
    <header className={user?"top signed-header":"top"}>
      <div className="nav wrap">
        <Brand href={preview ? "/settings/kiosk-preview" : kiosk ? "/kiosk" : cashier ? "/stall-pos" : "/"} />
        {!role && !kiosk && <nav>
          <Link className={path === "/" ? "current" : ""} href="/">
            <Utensils size={16} /> منوی غذا
          </Link>
          <Link
            className={path === "/tracking" ? "current" : ""}
            href="/tracking"
          >
            <ClipboardList size={16} /> پیگیری سفارش
          </Link>
          <Link href="/workspace">
            <UserRound size={16} /> پنل کاربری
          </Link>
        </nav>}
        <div className={`tools ${styles.tools}`}>
          {user && <AccountMenu user={user} cashier={cashier} />}
          <HelpButton />
          {role === "manager" && !cashier && !kiosk && !path.startsWith("/help") && (
            <a className="icon" href={"http://127.0.0.1:4310/#pages:" + encodeURIComponent(path)}
              target="_blank" rel="noopener noreferrer" title="مستندات این صفحه" aria-label="مستندات این صفحه">
              <BookOpen size={19} />
            </a>
          )}
          {user&&!cashier&&<><NotificationBell key={user.id} account={user.id}/>{demo&&<TestAccountSwitcher user={user}/>}</>}
          <button
            aria-label="تغییر تم"
            className="icon"
            onClick={() => {
              setDark(!dark);
              document.documentElement.dataset.theme = dark ? "light" : "dark";
              localStorage.setItem("nx-theme", dark ? "light" : "dark");
            }}
          >
            {dark ? <Sun size={19} /> : <Moon size={19} />}
          </button>
          {!cashier && !kiosk && <a className="icon" href={process.env.NEXT_PUBLIC_ORDER_SITE_URL || (role&&role!=="customer"?"/?storefront=1":"/")} target="_blank" rel="noopener noreferrer" title="سایت سفارش (تب جدید)" aria-label="باز کردن سایت سفارش در تب جدید"><ExternalLink size={19}/></a>}
          {!cashier&&!preview&&(!role||role==="customer")&&<Link className="bag" href={kiosk ? "/kiosk/cart" : "/cart"}>
            <ShoppingBag size={18} />
            <span>سبد سفارش</span>
            <b>{number(cart.count)}</b>
          </Link>}
          <HeaderClock />
        </div>
      </div>
    </header>
  );
}
