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
import { BasketProvider } from "@/components/shared/BasketProvider";
import NetworkState from "@/components/shared/NetworkState";
import Header, { Brand } from "@/components/shared/Header";
export const metadata = {
  title: "نکسورا | فود هال",
  description: "منوی غرفه‌ها و سفارش آنلاین فود هال نکسورا",
};
export default async function Layout({ children }: { children: React.ReactNode }) {
  const user=await actor();
  return (
    <html lang="fa" dir="rtl" data-scroll-behavior="smooth">
      <body>
        <BasketProvider key={user?.id||"guest"} account={user?.id}>
          <a href="#main" className="skip">
            رفتن به محتوا
          </a>
          <Header user={user} demo={isDemo()} />
          <NetworkState /><ToastHost/>
          <div className={user?"panel-layout":"wrap"}>
            {user&&<PanelSidebar user={user}/>}
            <main id="main">{children}</main>
          </div>
          <footer className="wrap">
            <Brand />
            <span>آشپزخانه‌های مستقل، یک میز مشترک.</span>
            <small dir="ltr">NEXORA · FOOD HALL</small>
          </footer>
        </BasketProvider>
      </body>
    </html>
  );
}
