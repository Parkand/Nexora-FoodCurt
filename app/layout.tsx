import "@fontsource/vazirmatn/arabic-400.css";
import "@fontsource/vazirmatn/arabic-600.css";
import "@fontsource/vazirmatn/arabic-800.css";
import "./globals.css";
import { BasketProvider } from "@/components/shared/BasketProvider";
import NetworkState from "@/components/shared/NetworkState";
import Header, { Brand } from "@/components/shared/Header";
export const metadata = {
  title: "نکسورا | فود هال",
  description: "منوی غرفه‌ها و سفارش آنلاین فود هال نکسورا",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fa" dir="rtl">
      <body>
        <BasketProvider>
          <a href="#main" className="skip">
            رفتن به محتوا
          </a>
          <Header />
          <NetworkState />
          <main id="main" className="wrap">
            {children}
          </main>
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
