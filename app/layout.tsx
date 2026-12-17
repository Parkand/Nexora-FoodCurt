import ToastHost from "@/components/shared/ToastHost";
import "@/components/tasks/tasks.css";
import "@fontsource/vazirmatn/arabic-400.css";
import "@fontsource/vazirmatn/arabic-600.css";
import "@fontsource/vazirmatn/arabic-800.css";
import "./globals.css";
import "./panel.css";
import "./office.css";
import "./panel-header.css";
import "./stall-cards.css";
import PanelSidebar from "@/components/workspace/PanelSidebar";
import { actor, isDemo } from "@/server/session";
import { headers } from "next/headers";
import { localDemoSwitchAllowed } from "@/domain/demo-switch";
import StoreShell from "@/components/shared/StoreShell";
import "./kiosk-portrait.css";
import NetworkState from "@/components/shared/NetworkState";
import Header, { Brand } from "@/components/shared/Header";
import { HelpProvider } from "@/components/help/HelpButton";
import { helpFor } from "@/domain/help";
export const metadata = {
  title: "نکسورا | فود هال",
  description: "منوی غرفه‌ها و سفارش آنلاین فود هال نکسورا",
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  const session = await actor(true);
  const cashier = session && "posCashier" in session && session.posCashier === true ? session : null;
  const user = cashier ? null : session;
  const requestHeaders = await headers();
  const demoSwitch = localDemoSwitchAllowed(isDemo(), {
    host: requestHeaders.get("host"),
    forwardedHost: requestHeaders.get("x-forwarded-host"),
  });
  return (
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <body>
        <NetworkState /><ToastHost />
        <HelpProvider items={helpFor(session,!!cashier)}>
        <StoreShell account={user?.id} demo={isDemo()}
          header={<Header user={user} demo={demoSwitch} />}
          cashierHeader={cashier && <Header user={cashier} demo={false} cashier />}
          sidebar={user && <PanelSidebar user={user} />}
          footer={<footer className="wrap"><Brand /><span>آشپزخانه‌های مستقل، یک میز مشترک.</span><small dir="ltr">NEXORA · FOOD HALL</small></footer>}>
          {children}
        </StoreShell>
        </HelpProvider>
      </body>
    </html>
  );
}
