# Nexora FoodCurt — به‌روزرسانی کادر پیگیری سفارش

این بسته روی نسخهٔ نصب‌شدهٔ Tracking4Digit اعمال می‌شود. مقصد نصب: `F:\Nexora foodcurt`، با Node.js 24 و وابستگی‌های از قبل نصب‌شدهٔ پروژه.

1. سایت را با `Ctrl+C` متوقف کنید. فایل ZIP را در پوشهٔ پروژه قرار دهید و همان‌جا در `.nexora-tracking-ui` استخراج کنید.
2. `Install.cmd` را اجرا کنید. فقط `components/tracking/TrackingForm.tsx` و `components/tracking/TrackingLookup.module.css` تغییر می‌کنند. ابتدا سازگاری سورس بررسی و بک‌آپ در `.nexora-tracking-ui-backups` ذخیره می‌شود. اگر بررسی TypeScript شکست بخورد، تغییرات سورس برگردانده می‌شوند.
3. پس از نصب موفق، `Restart.cmd` را اجرا کنید و منتظر `Ready` بمانید. این اسکریپت همان `npm.cmd run dev` را با دیتابیس محلی فعلی اجرا می‌کند.

## رفتار جدید

- کادر جست‌وجو با کارت‌های سفارش هم‌عرض است. دو فیلد در دسکتاپ کنار هم و در موبایل زیر هم نمایش داده می‌شوند.
- `0000` نمونهٔ داخل فیلد قدیمی بود، نه کد سفارش. راهنمای «کد روی رسید» جایگزین آن شد. کد کوتاه سفارش‌های جدید همچنان پس از ورود چهار رقم به‌صورت خودکار جست‌وجو می‌شود.
- شمارهٔ کامل را در فیلد جدا وارد کنید و «جست‌وجو» یا Enter را بزنید. برای بازگشت به همهٔ سفارش‌ها، فیلد را خالی کنید و دوباره «جست‌وجو» را بزنید.
- این بسته فقط رابط کاربری را تغییر می‌دهد. منطق صدور کد، جست‌وجوی شمارهٔ کامل در فهرست فعلی حساب، سفارش‌ها، دیتابیس و تنظیمات شبکه بدون تغییر می‌مانند.

## بازگردانی

سایت را متوقف کنید. مسیر زیر را با مسیر دقیق چاپ‌شده پس از `Backup:` جایگزین کنید:

```powershell
& 'F:\Nexora foodcurt\.nexora-tracking-ui\Install.cmd' --undo 'F:\Nexora foodcurt\.nexora-tracking-ui-backups\backup-XXXXXX'
```

## متن پیشنهادی کامیت

```text
feat(tracking): add a dedicated invoice search button

Match the search panel width to order cards and stack fields on mobile.
Replace the sample short code with a receipt hint.
```
