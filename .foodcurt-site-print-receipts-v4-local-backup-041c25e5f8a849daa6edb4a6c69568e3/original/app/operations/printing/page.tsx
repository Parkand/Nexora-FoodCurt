import Title from '@/components/shared/PageTitle';
import QueuedReceipt from '@/components/operations/QueuedReceipt';
import { requireRole } from '@/server/workspace';
import { canUsePrintDesk, confirmPrint, printInbox, readPrintSettings } from '@/server/site-print';
import { revalidatePath } from 'next/cache';

async function confirm(id:string, _form:FormData) {
  'use server';
  const user=await requireRole(['manager','operations']);
  await confirmPrint(user,id);
  revalidatePath('/operations/printing');
}
export default async function Page({searchParams}:{searchParams:Promise<{destination?:string;status?:string}>}) {
  const user=await requireRole(['manager','operations']);
  if(!canUsePrintDesk(user)) return <p>صف چاپ فقط در پنل شعبه در دسترس است.</p>;
  const query=await searchParams, destination=typeof query.destination==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(query.destination) ? query.destination : '', confirmed=query.status==='confirmed';
  const [settings, rows]=await Promise.all([readPrintSettings(),printInbox(user,destination,confirmed)]);
  return <><Title tag="PRINT DESK" title="صف چاپ سفارش سایت" />
    <p><a className="btn" href="/operations">بازگشت به مرکز عملیات</a>{' '}{user.role==='manager'&&<a className="btn" href="/settings/printing">تنظیمات چاپ</a>}</p>
    <form action="/operations/printing" method="get" className="panel">
      <label>مقصد <select name="destination" defaultValue={destination}>
        <option value="">همه مقصدها</option>{settings.destinations.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
        {destination&&!settings.destinations.some(d=>d.id===destination)&&<option value={destination}>مقصد حذف‌شده</option>}
      </select></label>{' '}
      <label>وضعیت <select name="status" defaultValue={confirmed?'confirmed':'pending'}><option value="pending">در انتظار</option><option value="confirmed">تأییدشده توسط اپراتور</option></select></label>{' '}
      <button type="submit" className="btn">اعمال فیلتر / تازه‌سازی</button>
    </form>
    <p>پرینتر و کاغذ را در پنجرهٔ چاپ مرورگر انتخاب کنید. فقط پس از دیدن فیش کاغذی، چاپ را تأیید کنید. این تأیید گزارش اپراتور است، نه گزارش دستگاه. حداکثر ۵۰ فیش نمایش داده می‌شود.</p>
    {rows.length===0&&<p>فیشی در این نما نیست.</p>}
    {rows.map(({job,allowed})=><article className="panel" key={job.id}>
      <h2>{job.output.kind==='call-center'?'سرجمع کال‌سنتر':job.output.group.name} · سفارش <bdi>{job.output.code}</bdi></h2>
      <p>{job.destination.name} — {job.destination.width===58?'۵۸':'۸۰'} میلی‌متر{job.fallback?' — مقصد پشتیبان':''}</p>
      {!allowed&&<p className="alert">شرایط فیش تغییر کرده است؛ چاپ این فیش مجاز نیست.</p>}
      <QueuedReceipt job={job} allowed={allowed} />
      {job.state==='pending'?<form action={confirm.bind(null,job.id)}><button className="btn" type="submit">تأیید چاپ انجام‌شده</button></form>:<p>تأییدکننده: {job.confirmedBy}</p>}
    </article>)}
  </>;
}
