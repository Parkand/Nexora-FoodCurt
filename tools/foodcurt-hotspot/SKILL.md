---
name: foodcurt-hotspot
description: Run or troubleshoot FoodCurt on a phone through its own hotspot using the verified Windows Wi-Fi profile and a temporary firewall rule.
version: '3.2'
---

# FoodCurt hotspot access

## تأیید اجرای سایت

برای درخواست اجرای FoodCurt، ابتدا این Skill را بخوان. اگر به آن دسترسی نداری، فایل را درخواست کن و روند اجرا را حدس نزن. مقصد فقط `F:\Nexora foodcurt` است. پیش از اجرای سایت یا ارائهٔ فرمانی که آن را راه می‌اندازد، تأیید صریح همین نوبت را در چت بگیر: آیا کاربر اجرای محیط تست محلی را با احتمال اجرای migration، seed و worker می‌پذیرد؟ پس از تأیید، راه‌انداز `Restart-FoodCurt.ps1` را با `-ApprovedLocalRun` اجرا کن؛ در PowerShell دوباره درخواست تایپ `RESTART` نکن. اگر به ویندوز دسترسی نداری، دستور بده و ادعا نکن که سایت را اجرا کرده‌ای.

### سؤال‌های پیش از راه‌اندازی

برای «سایت را اجرا کن» یا «دوباره اجرا کن»، در همان پاسخ اول، هر سؤالِ هنوز بی‌پاسخ را جدا و شماره‌دار بپرس:

1. آیا اجرای FoodCurt از `F:\Nexora foodcurt` در محیط تست محلی را برای همین نوبت، با احتمال اجرای migration، seed و worker، تأیید می‌کنی؟
2. دسترسی از گوشی از طریق هات‌اسپات را هم می‌خواهی یا فقط کامپیوتر؟

«بله» در پاسخ به سؤال تأیید اجرا برای همان نوبت کافی است؛ خواندن دوبارهٔ Skill مجوز را باطل نمی‌کند. پاسخ مبهم به سؤال گوشی مجوز فعال‌سازی نیست؛ اجرای محلیِ تأییدشده را معطل آن نکن. اگر کاربر از قبل «فقط کامپیوتر» یا «گوشی هم» گفته، همان انتخاب را لحاظ کن و دوباره نپرس.

بعد از تأیید، فرمان مرحلهٔ ۱ را با مسیر کامل بده؛ `RESTART` یا تأیید دوباره نخواه. اگر کاربر «گوشی هم» را انتخاب کرده، **در همان پاسخ هر دو مرحله و هر دو فرمان را بده**. منتظر آماده‌شدن سایت برای ارائهٔ فرمان دوم نمان؛ فقط اجرای آن را به آماده‌شدن سایت مشروط کن. برای «فقط کامپیوتر» یا انتخاب نامشخص، فقط مرحلهٔ ۱ را بده. اگر سایت از قبل آماده است و کاربر گوشی می‌خواهد، فقط مرحلهٔ ۲ را بده.

### مرحلهٔ ۱ — سایت، PowerShell معمولی

```powershell
& 'F:\Nexora foodcurt\tools\foodcurt-hotspot\Restart-FoodCurt.ps1' -ApprovedLocalRun
```

پنجره را باز نگه دار و `http://127.0.0.1:3000/login` را روی کامپیوتر باز کن. این فرمان فقط سایت محلی را اجرا می‌کند؛ دسترسی گوشی ایجاد نمی‌کند. اگر فایل یا پارامتر موجود نیست، نسخهٔ نصب‌شده را بررسی کن و مسیر جایگزین حدس نزن.

### مرحلهٔ ۲ — گوشی، فقط پس از باز شدن صفحهٔ ورود محلی

در PowerShell جداگانه با Run as administrator:

```powershell
& 'F:\Nexora foodcurt\tools\foodcurt-hotspot\Start-FoodCurtHotspot.ps1'
```

اگر کامپیوتر به هات‌اسپات خود کاربر متصل است، `YES` برای قانون موقت فایروال وارد شود. آدرس چاپ‌شده پس از `Ready` **اسکریپت هات‌اسپات** را روی گوشی باز کن؛ برای پروفایل فعلی معمولاً `http://192.168.180.233:3010/login` است. تا صفحه روی گوشی باز نشده، دسترسی گوشی را تأییدشده اعلام نکن. اگر ورود محلی باز نشد، مرحلهٔ دوم را اجرا نکن.

- Only project destination: `F:\Nexora foodcurt`. Keep the phone hotspot and the existing FoodCurt instance running. Do not start `npm run dev` as a side effect (it may run migrations, seed and worker).
- Method verified by the user: Node TCP relay on the PC Wi-Fi IPv4 port 3010 to `127.0.0.1:3000`; inbound Windows firewall allowance only for the hotspot gateway; the current Wi-Fi IPv4 must be present in Next.js `allowedDevOrigins` for dev interactivity. Do not use a wildcard, disable the firewall, expose PostgreSQL, or open/read secrets or data files.
- Keep the bundled `Start-FoodCurtHotspot.ps1` and `relay.cjs` together. Check local `/login` first. Run the script in elevated Windows PowerShell only for a requested phone session, verify Wi-Fi is on the user's hotspot and type `YES`. Use the URL printed after `Ready`. Keep the window open. Test theme and colleague tab on PC then phone; do not submit real phone numbers or OTPs over HTTP.
- Verified Windows hotspot profile: manual IPv4 `192.168.180.233`, prefix `24` (mask `255.255.255.0`), gateway and preferred DNS `192.168.180.176`, no alternate DNS. The user reported Wi-Fi worked after disconnect/reconnect. Preserve this profile; do not reapply it automatically or reuse these addresses on another network. If the gateway or subnet changes, or connectivity breaks, revert that profile to Automatic (DHCP). The manual IP is not a DHCP reservation and can conflict; prefer a reservation if supported. The script still detects current Wi-Fi IPv4 and gateway at runtime.
- For the verified profile, keep the exact `192.168.180.233` entry in `F:\Nexora foodcurt\next.config.mjs` under `allowedDevOrigins` (no scheme or port). If the actual IP changes, inspect the current configuration and update only the exact origin as needed, with a backup and user approval for any restart that can run migrations, seed or worker.
- Session sequence: verify `http://127.0.0.1:3000/login`; in a separate elevated PowerShell run `& 'F:\Nexora foodcurt\tools\foodcurt-hotspot\Start-FoodCurtHotspot.ps1'`; verify detected Wi-Fi is the user's hotspot and type `YES`. Open the URL printed after `Ready` (expected `http://192.168.180.233:3010/login` on this profile). Keep both windows open and test controls on both devices.
- If local login fails, do not open the hotspot rule. `npm run dev exited with code 1` is a wrapper symptom, not the root error. Use the preceding output; check listeners and `node --check next.config.mjs` without restarting. A successful standalone PostgreSQL start/stop does not validate migration, seed, worker, or Next.js. For an authorized retry in an approved local test environment only, use the bundled `Restart-FoodCurt.ps1` with `-ApprovedLocalRun` (it runs Node with `--trace-uncaught`) and collect a redacted error. Never delete `.data`, read secrets, or kill an unknown listener.
- Rule is scoped to Wi-Fi, the exact local IPv4 and TCP 3010, gateway and Node executable. Stop with Ctrl+C; verify the removal message. If the session was forcibly closed, run the same script with `-Cleanup` in elevated PowerShell after verifying the relay is stopped. Do not make an always-on rule without a separate decision.
- If port 3010 is occupied, do not kill unknown processes. If PC cannot open the URL, diagnose the relay first. If HTML loads but controls do not respond, verify `allowedDevOrigins` and Next.js effective config before treating it as a firewall issue.
