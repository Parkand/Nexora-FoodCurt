# نقشه داده‌های JSONB و مسیر حسابرسی
<!-- pages: /finance /operations /tracking /stall-pos /stall-pos/settings /stalls /people /office /hygiene /tasks /reports /kitchen /courier /statements -->
## اسناد عمومی
در server/db.ts:25 خواندن بر مبنای kind و مرتب‌سازی بر مبنای id انجام می‌شود؛ تابع put در تعارض این دو کلید کل data را جایگزین می‌کند. قبل از اصلاح باید فیلدهای قبلی حفظ شوند. نمونه‌ها: stall پرونده غرفه، ledger ثبت دفتر، formula نسخه محاسبه و statement نتیجه دوره. این کلیدها جدول جدا نیستند.
## سفارش
orders.data در domain/types.ts:87 با Order توصیف شده است. customer و phone صاحب سفارش، address و deliveryPoint مقصد، mode روش تحویل، method روش پرداخت، paid و paidAmount وضعیت و مبلغ وصول، fee کرایه و total جمع هستند. trackingCode اختیاری است و با تلفن معنی پیدا می‌کند. code کد سفارش و rev نسخه تغییر است. token با token_hash یکی نیست؛ مقدار واقعی آنها را منتشر نکنید.
tickets آرایه فیش غرفه است؛ stall شناسه غرفه و lines اقلام فیش است. قیمت و تعداد ردیف برای فروش تاریخی استفاده می‌شود. audit آرایه زمان، عامل، عمل و توضیح است. dispatch وضعیت ارسال است، نه وضعیت پخت. refund مبلغ و وضعیت استرداد و staffRating امتیاز داخلی را نگه می‌دارند. برای جست‌وجوی کلیدهای اختیاری، نبود کلید را با صفر یکی نگیرید.
## هویت و منو
accounts.data مشخصات حساب و نقش را نگه می‌دارد؛ Actor در domain/types.ts:11 نمای برنامه است. password_hash ستون مجزاست. dishes.data به Dish در همان فایل ارجاع دارد؛ تعلق کالا به غرفه از داده است و در تعریف اولیه کلید خارجی ندارد. تغییر قیمت جاری، مبنای بازسازی فروش تاریخی نیست.
## دریافت و شیفت
stall_pos_sales.receipt با PosReceipt و stall_pos_sessions.settlement با PosSettlement در domain/stall-pos.ts:57 و :65 تطبیق داده می‌شوند. در شیفت باز settlement خالی است؛ بستن با closed_at و closed_by و نتیجه تسویه انجام می‌شود. برای دریافت‌های بعدی به جدول دریافت مراجعه کنید؛ صرف نسخه اولیه رسید کافی نیست. در db/001.sql:68 شناسه نشست به داده قدیمی افزوده می‌شود و برای فروش قدیمی می‌تواند تهی باشد.
## رویداد و انتقال
در server/db.ts:36 بدنه event متناسب با نوع موجودیت ارسال می‌شود؛ ساختار واحدی برای همه نوع‌ها فرض نکنید. events.data و inbox.data را با kind و entity و version بخوانید. id شناسه رویداد است و seq ترتیب انتقال را نشان می‌دهد. درخت نوع‌ها در بخش مدل‌ها توصیف کد است، نه نمونه داده واقعی.
