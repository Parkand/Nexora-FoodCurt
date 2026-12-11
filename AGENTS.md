<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->


<!-- foodcurt-hotspot-run-policy -->
## اجرای محلی FoodCurt — راهنمای چت تازه

مقصد فقط `F:\Nexora foodcurt` است. در درخواست اجرا یا دسترسی گوشی، ابتدا `tools/foodcurt-hotspot/SKILL.md` را بخوان؛ برای تحویل بسته، `tools/foodcurt-release-delivery/SKILL.md` را هم بخوان. اگر فایل‌ها در چت در دسترس نیستند، درخواست پیوست کن؛ به تاریخچه یا حافظه متکی نباش.

اگر سایت باید راه بیفتد، تأیید صریح همان نوبت برای محیط تست با احتمال migration، seed و worker لازم است. انتخاب «فقط کامپیوتر یا گوشی هم» مستقل است؛ فقط موارد بی‌پاسخ را بپرس. برای نصب یا تحویل گزارش منتظر تأیید اجرا نمان.

- پس از تأیید اجرا، مرحلهٔ ۱ را در PowerShell معمولی بده: `& 'F:\Nexora foodcurt\tools\foodcurt-hotspot\Restart-FoodCurt.ps1' -ApprovedLocalRun`. تأیید دوباره یا `RESTART` نخواه. این فرمان به‌تنهایی گوشی را وصل نمی‌کند.
- اگر کاربر «گوشی هم» خواست، **هر دو فرمان را در همان پاسخ و جداگانه بده**. اجرای مرحلهٔ ۲، نه ارائهٔ آن، باید تا باز شدن `http://127.0.0.1:3000/login` صبر کند. مرحلهٔ ۲ در PowerShell جداگانهٔ ادمین: `& 'F:\Nexora foodcurt\tools\foodcurt-hotspot\Start-FoodCurtHotspot.ps1'`. روی هات‌اسپات خود کاربر، `YES` صرفاً برای قانون موقت است؛ آدرس گوشی از پیام `Ready` همین اسکریپت گرفته می‌شود.
- اگر سایت از قبل آماده است و کاربر گوشی می‌خواهد، فقط مرحلهٔ ۲ را بده؛ راه‌اندازی مجدد لازم نیست. تا آزمون مرورگر گوشی، دسترسی را تأییدشده ندان. بدون دسترسی واقعی به ویندوز، فقط راهنما بده و ادعای اجرا نکن.

