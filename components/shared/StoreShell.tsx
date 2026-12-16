"use client";
import {usePathname} from "next/navigation";
import {BasketProvider} from "./BasketProvider";
import Header from "./Header";
export default function StoreShell({children, header, cashierHeader, sidebar, footer, account, demo}: {children: React.ReactNode; header: React.ReactNode; cashierHeader?: React.ReactNode; sidebar: React.ReactNode; footer: React.ReactNode; account?: string; demo: boolean}) {
  const path = usePathname();
  const preview = path === "/settings/kiosk-preview";
  const kiosk = preview || path === "/kiosk" || path.startsWith("/kiosk/");
  const pos = path === "/stall-pos";
  const panel = !kiosk && Boolean(account);
  return <BasketProvider key={preview ? "kiosk-preview" : kiosk ? "kiosk" : account || "guest"} account={kiosk ? undefined : account} kiosk={kiosk}>
    <div className={kiosk ? "kiosk-shell" : pos ? "pos-viewport" : undefined}>
      <a href="#main" className="skip">رفتن به محتوا</a>
      {kiosk ? <Header user={null} demo={demo} kiosk preview={preview} /> : ((pos || path === "/profile") && cashierHeader) || header}
      <div className={panel ? "panel-layout" : pos ? "wrap pos-cashier-layout" : "wrap"}>
        {!kiosk && sidebar}
        <main id="main">{children}</main>
        {panel && footer}
      </div>
      {kiosk ? <footer className="wrap">NEXORA · FOOD HALL</footer> : !panel && footer}
    </div>
  </BasketProvider>;
}
