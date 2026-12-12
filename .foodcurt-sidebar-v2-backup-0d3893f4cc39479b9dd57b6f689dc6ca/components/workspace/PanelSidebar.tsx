"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import {
  Activity, Bike, BookOpen, Calculator, ChevronDown, ClipboardCheck, Folder,
  Inbox, LayoutDashboard, Menu, PackageSearch, Receipt, Settings, ShoppingBag,
  ShoppingCart, SlidersHorizontal, Store, Users, Utensils, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import type { Actor } from "@/domain/types";
import { navigation } from "@/domain/navigation";
import styles from "./PanelSidebar.module.css";

type Item = ReturnType<typeof navigation>[number];
const groups = [
  { id: "team", title: "افراد و امور اداری", icon: Users, paths: ["/people", "/tasks", "/office"] },
  { id: "operations", title: "عملیات و غرفه‌ها", icon: Store, paths: ["/operations", "/stalls", "/admin", "/stall-menu", "/kitchen", "/courier"] },
  { id: "finance", title: "مالی", icon: Wallet, paths: ["/operations/history", "/finance", "/statements", "/settings"] },
  { id: "orders", title: "سفارش‌ها", icon: ShoppingBag, paths: ["/", "/cart", "/tracking"] },
];
const icons: Record<string, LucideIcon> = {
  "/workspace": LayoutDashboard, "/people": Users, "/tasks": ClipboardCheck, "/office": Inbox,
  "/operations": Activity, "/stalls": Store, "/admin": SlidersHorizontal, "/stall-menu": BookOpen,
  "/kitchen": Utensils, "/courier": Bike, "/operations/history": Receipt, "/finance": Calculator,
  "/statements": Wallet, "/settings": Settings, "/": ShoppingBag, "/cart": ShoppingCart, "/tracking": PackageSearch,
};
const listed = new Set(groups.flatMap(group => group.paths));

function PanelNavigation({ items, path, close }: { items: Item[]; path: string; close: () => void }) {
  const byPath = new Map(items.map(item => [item.href, item]));
  const active = items.reduce<string | undefined>((best, { href }) => {
    const matches = path === href || (href !== "/" && path.startsWith(`${href}/`));
    return matches && href.length > (best?.length ?? 0) ? href : best;
  }, undefined);
  const link = (item: Item) => {
    const Icon = icons[item.href] ?? Folder;
    return <Link key={item.href} className={styles.link} href={item.href} onClick={close}
      aria-current={active === item.href ? (path === item.href ? "page" : "location") : undefined}>
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{item.href === "/settings" ? "تنظیمات عمومی" : item.title}</span>
    </Link>;
  };
  return <>
    <small className="eyebrow">NEXORA PANEL</small>
    <nav className={styles.nav} aria-label="صفحات پنل" dir="rtl">
      {items.filter(item => !listed.has(item.href)).map(link)}
      {groups.map(({ id, title, icon: Icon, paths }) => {
        const links = paths.flatMap(href => { const item = byPath.get(href); return item ? [item] : []; });
        if (!links.length) return null;
        const containsActive = paths.some(href => href === active);
        return <details key={id} className={styles.group} open={containsActive}>
          <summary className={styles.summary} data-current={containsActive || undefined}>
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
            <span>{title}</span>
            <ChevronDown className={styles.chevron} size={15} aria-hidden="true" />
          </summary>
          <div className={styles.links}>{links.map(link)}</div>
        </details>;
      })}
    </nav>
  </>;
}

export default function PanelSidebar({ user }: { user: Actor }) {
  const path = usePathname() ?? "";
  const drawer = useRef<HTMLDialogElement>(null);
  const items = navigation(user);
  const close = () => drawer.current?.close();
  return <>
    <aside className="panel-sidebar"><PanelNavigation key={path} items={items} path={path} close={close} /></aside>
    <div className="mobile-panel-nav">
      <button type="button" className="action row" onClick={() => drawer.current?.showModal()} aria-haspopup="dialog">
        <Menu size={18} aria-hidden="true" /> منوی پنل
      </button>
      <dialog className="panel-drawer" ref={drawer} aria-label="منوی پنل" onClick={event => {
        if (event.target === drawer.current && event.clientX < drawer.current.getBoundingClientRect().left) close();
      }}>
        <button type="button" className="icon" aria-label="بستن منو" onClick={close}><X size={18} aria-hidden="true" /></button>
        <PanelNavigation key={path} items={items} path={path} close={close} />
      </dialog>
    </div>
  </>;
}
