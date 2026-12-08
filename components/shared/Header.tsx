"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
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
import NotificationBell from "./NotificationBell";
import TestAccountSwitcher from "./TestAccountSwitcher";
export function Brand() {
  return (
    <Link href="/" className="brand">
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
export default function Header({user,demo}:{user:Actor|null;demo:boolean}) {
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
        <Brand />
        {!role && <nav>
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
        <div className="tools">
          {user&&<><Link href="/profile" className="signed-name">{user.avatar?<img className="avatar" alt="" src={user.avatar}/>:<UserRound size={18}/>}<span><strong>{user.name}</strong><small>{roleNames[user.role]}</small></span></Link><NotificationBell key={user.id} account={user.id}/>{demo&&<TestAccountSwitcher user={user}/>}</>}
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
          {(!role||role==="customer")&&<Link className="bag" href="/cart">
            <ShoppingBag size={18} />
            <span>سبد سفارش</span>
            <b>{number(cart.count)}</b>
          </Link>}
        </div>
      </div>
    </header>
  );
}
