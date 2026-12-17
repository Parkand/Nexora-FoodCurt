import Link from 'next/link';
import { actor } from '@/server/session';
import { canPreviewOrders, previewStalls } from '@/server/live-receipt-preview';

export const dynamic = 'force-dynamic';
export default async function LiveReceiptPreview() {
  const user = await actor();
  return <main dir="rtl" style={{ maxWidth: '38rem', margin: '2rem auto', padding: '1rem' }}>
    <h1>پیش‌نمایش فیش سفارش واقعی</h1>
    {!canPreviewOrders(user) ? <p>این صفحه مخصوص مدیر، عملیات و حساب غرفه در شعبه است. <Link href="/login">ورود</Link></p> : <>
      <p>این صفحه فقط PDF می‌سازد و کاری به صف چاپ ندارد. برای فیش مشتری، کد فروش صندوق و برای آشپزخانه، کد سفارش را وارد کنید.</p>
      <form action="/api/live-receipt-preview" method="post" style={{ display: 'grid', gap: '1rem' }}>
        <label>نوع فیش<br/><select name="kind"><option value="booth">مشتری غرفه (فروش صندوق)</option><option value="kitchen">آشپزخانه (نسخه فعلی)</option><option value="kitchen-edit">آشپزخانه (مقایسه پس از اصلاح)</option></select></label>
        <label>غرفه<br/><select name="stall" required defaultValue={user.role === 'stall' ? user.stall : ''}><option value="" disabled>انتخاب غرفه</option>{(await previewStalls(user)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <label>کد فیش یا سفارش<br/><input name="code" dir="ltr" autoComplete="off" required maxLength={18}/></label>
        <button type="submit">نمایش PDF</button>
      </form>
    </>}
  </main>;
}
