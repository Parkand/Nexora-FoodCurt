"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import {
  Activity, Bike, BookOpen, Calculator, ChevronDown, ClipboardCheck, Folder, FileText, ShieldCheck,
  Inbox, LayoutDashboard, Menu, PackageSearch, PanelRightClose, PanelRightOpen, Receipt, Settings, ShoppingBag,
  ShoppingCart, SlidersHorizontal, Store, Users, Utensils, Wallet, X,
  type LucideIcon,
} from "lucide-react";
import type { Actor } from "@/domain/types";
import { navigation } from "@/domain/navigation";
import styles from "./PanelSidebar.module.css";

type Item = ReturnType<typeof navigation>[number];
const groups = [
  { id: "team", title: "افراد و امور اداری", paths: ["/people", "/tasks", "/office", "/reports"] },
  { id: "operations", title: "عملیات و غرفه‌ها", paths: ["/operations", "/hygiene", "/stalls", "/admin", "/stall-menu", "/stall-pos", "/stall-pos/settings", "/kitchen", "/courier"] },
  { id: "finance", title: "مالی", paths: ["/operations/history", "/finance", "/statements", "/settings"] },
  { id: "orders", title: "سفارش‌ها", paths: ["/", "/cart", "/tracking"] },
];
const icons: Record<string, LucideIcon> = {
  "/workspace": LayoutDashboard, "/people": Users, "/tasks": ClipboardCheck, "/office": Inbox,
  "/operations": Activity, "/hygiene": ShieldCheck, "/reports": FileText, "/stalls": Store, "/admin": SlidersHorizontal, "/stall-menu": BookOpen,
  "/stall-pos": Calculator, "/stall-pos/settings": Settings, "/kitchen": Utensils, "/courier": Bike, "/operations/history": Receipt, "/finance": Calculator,
  "/statements": Wallet, "/settings": Settings, "/": ShoppingBag, "/cart": ShoppingCart, "/tracking": PackageSearch,
};
const listed = new Set(groups.flatMap(group => group.paths));
const minWidth = 284;
const maxWidth = 420;
const defaultWidth = 304;
const preferenceKey = "nexora.panel-sidebar.v2";
const fitWidth = (width: number) => Math.round(Math.min(maxWidth, Math.max(minWidth, width)));
function savePreference(width: number, collapsed: boolean) {
  try { localStorage.setItem(preferenceKey, JSON.stringify({ width, collapsed })); } catch { /* Optional preference. */ }
}

function PanelNavigation({ items, path, close, rail = false }: { items: Item[]; path: string; close: () => void; rail?: boolean }) {
  const byPath = new Map(items.map(item => [item.href, item]));
  const active = items.reduce<string | undefined>((best, { href }) => {
    const matches = path === href || (href !== "/" && path.startsWith(`${href}/`));
    return matches && href.length > (best?.length ?? 0) ? href : best;
  }, undefined);
  const link = (item: Item) => {
    const Icon = icons[item.href] ?? Folder;
    const title = item.href === "/settings" ? "تنظیمات عمومی" : item.title;
    return <Link key={item.href} className={styles.link} href={item.href} onClick={event=>{
      if (path === "/stall-pos" && item.href === "/stall-pos/settings" && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey &&
          !window.dispatchEvent(new Event("foodcurt:leave-pos-for-settings", { cancelable: true }))) {
        event.preventDefault();
        return;
      }
      close();
    }} title={rail ? title : undefined}
      aria-label={rail ? title : undefined} aria-current={active === item.href ? (path === item.href ? "page" : "location") : undefined}>
      <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
      {!rail && <span>{title}</span>}
    </Link>;
  };
  return <nav className={`${styles.nav} ${rail ? styles.rail : ""}`} aria-label="صفحات پنل" dir="rtl">
      {items.filter(item => !listed.has(item.href)).map(link)}
      {groups.map(({ id, title, paths }) => {
        const links = paths.flatMap(href => { const item = byPath.get(href); return item ? [item] : []; });
        if (!links.length) return null;
        if (rail) return <div key={id} className={styles.railGroup} role="group" aria-label={title}>{links.map(link)}</div>;
        return <details key={id} className={styles.group} open={paths.some(href => href === active)}>
          <summary className={styles.summary}>
            <span>{title}</span>
            <ChevronDown className={styles.chevron} size={15} aria-hidden="true" />
          </summary>
          <div className={styles.links}>{links.map(link)}</div>
        </details>;
      })}
    </nav>;
}

export default function PanelSidebar({ user }: { user: Actor }) {
  const path = usePathname() ?? "";
  const pos = path === "/stall-pos";
  return <Sidebar key={pos ? "pos" : "panel"} user={user} path={path} pos={pos} />;
}

function Sidebar({ user, path, pos }: { user: Actor; path: string; pos: boolean }) {
  const drawer = useRef<HTMLDialogElement>(null);
  const desktopId = useId();
  const [width, setWidth] = useState(defaultWidth);
  const [collapsed, setCollapsed] = useState(pos);
  const drag = useRef<{ id: number; x: number; start: number; latest: number } | null>(null);
  useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(preferenceKey) ?? "null");
      if (typeof stored?.width === "number" && Number.isFinite(stored.width)) setWidth(fitWidth(stored.width));
      if (!pos && typeof stored?.collapsed === "boolean") setCollapsed(stored.collapsed);
    } catch { /* Use the layout defaults. */ }
  }, [pos]);

  const items = navigation(user);
  const close = () => drawer.current?.close();
  const commitWidth = (value: number) => {
    const size = fitWidth(value);
    setWidth(size);
    if (!pos) savePreference(size, false);
  };
  const move = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    current.latest = fitWidth(current.start + current.x - event.clientX);
    setWidth(current.latest);
  };
  const finishDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    drag.current = null;
    commitWidth(current.latest);
  };
  const resizeByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 32 : 8;
    const value = event.key === "ArrowLeft" ? width + step : event.key === "ArrowRight" ? width - step :
      event.key === "Home" ? minWidth : event.key === "End" ? maxWidth : undefined;
    if (value === undefined) return;
    event.preventDefault();
    commitWidth(value);
  };
  const toggleLabel = collapsed ? "باز کردن سایدبار" : "جمع کردن سایدبار";
  const Toggle = collapsed ? PanelRightOpen : PanelRightClose;
  return <>
    <aside className={`panel-sidebar ${styles.desktop}`} dir="rtl" data-collapsed={collapsed}
      style={{ "--sidebar-size": `${width}px` } as CSSProperties}>
      <div className={styles.desktopHeader}>
        {!collapsed && <small className="eyebrow">NEXORA PANEL</small>}
        <button type="button" className={styles.toggle} title={toggleLabel} aria-label={toggleLabel}
          aria-expanded={!collapsed} aria-controls={desktopId} onClick={() => {
            if (!pos) savePreference(width, !collapsed);
            setCollapsed(!collapsed);
          }}><Toggle size={18} strokeWidth={1.75} aria-hidden="true" /></button>
      </div>
      <div id={desktopId} className={styles.scroll}>
        <PanelNavigation key={`${path}:${collapsed}`} items={items} path={path} close={close} rail={collapsed} />
      </div>
      {!collapsed && <div className={styles.splitter} role="separator" tabIndex={0}
        aria-orientation="vertical" aria-label="عرض سایدبار" aria-controls={desktopId}
        aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={width}
        onKeyDown={resizeByKey} onDoubleClick={() => commitWidth(defaultWidth)}
        onPointerDown={event => {
          if (event.button !== 0 || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { id: event.pointerId, x: event.clientX, start: width, latest: width };
        }} onPointerMove={move} onPointerUp={finishDrag} onPointerCancel={finishDrag} onLostPointerCapture={finishDrag} />}
    </aside>
    <div className="mobile-panel-nav">
      <button type="button" className="action row" onClick={() => drawer.current?.showModal()} aria-haspopup="dialog">
        <Menu size={18} aria-hidden="true" /> منوی پنل
      </button>
      <dialog className="panel-drawer" ref={drawer} aria-label="منوی پنل" onClick={event => {
        if (event.target === drawer.current && event.clientX < drawer.current.getBoundingClientRect().left) close();
      }}>
        <button type="button" className="icon" aria-label="بستن منو" onClick={close}><X size={18} aria-hidden="true" /></button>
        <small className="eyebrow">NEXORA PANEL</small>
        <PanelNavigation key={path} items={items} path={path} close={close} />
      </dialog>
    </div>
  </>;
}
