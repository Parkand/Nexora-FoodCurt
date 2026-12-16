import Title from '@/components/shared/PageTitle';
import QueuedReceipt from '@/components/operations/QueuedReceipt';
import { requireRole } from '@/server/workspace';
import { canUsePrintDesk, retryPrint, printInbox, readPrintSettings } from '@/server/site-print';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

const labels={pending:'در انتظار',sending:'در حال ارسال',submitted:'تحویل به صف ویندوز',failed:'ارسال نشد',uncertain:'نتیجه نامشخص',blocked:'بدون چاپگر',cancelled:'ارسال متوقف شد',confirmed:'تأیید دستی (نسخه قبلی)'};
async function retry(id:string, _form:FormData) {
  'use server';
  const user=await requireRole(['manager','operations']);
  let notice='queued';
  try {await retryPrint(user,id);} catch {notice='rejected';}
  revalidatePath('/operations/printing');
  redirect(`/operations/printing?notice=${notice}`);
}
export default async function Page({searchParams}:{searchParams:Promise<{destination?:string;status?:string;notice?:string}>}) {
  const user=await requireRole(['manager','operations']);
  if(!canUsePrintDesk(user)) return <p>صف چاپ فقط در پنل شعبه در دسترس است.</p>;
  const query=await searchParams, destination=typeof query.destination==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(query.destination) ? query.destination : '';
  const status=typeof query.status==='string'&&Object.hasOwn(labels,query.status)?query.status:'';
  const [settings, rows]=await Promise.all([readPrintSettings(),printInbox(user,destination,status)]);
  return <><Title tag="PRINT DESK" title="صف چاپ مستقیم سفارش سایت" />
    <p><a className="btn" href="/operations">بازگشت به مرکز عملیات</a>{' '}{user.role==='manager'&&<a className="btn" href="/settings/printing">تنظیمات چاپ</a>}</p>
    {query.notice==='queued'&&<p role="status">درخواست ارسال در صف ثبت شد.</p>}
    {query.notice==='rejected'&&<p role="alert">ارسال ثبت نشد؛ وضعیت فیش و نام چاپگر فعال را بررسی کنید.</p>}
    <form action="/operations/printing" method="get" className="panel">
      <label>مقصد <select name="destination" defaultValue={destination}>
        <option value="">همه مقصدها</option>{settings.destinations.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
        {destination&&!settings.destinations.some(d=>d.id===destination)&&<option value={destination}>مقصد حذف‌شده</option>}
      </select></label>{' '}
      <label>وضعیت <select name="status" defaultValue={status}><option value="">همه وضعیت‌ها</option>{Object.entries(labels).map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>{' '}
      <button type="submit" className="btn">اعمال فیلتر / تازه‌سازی</button>
    </form>
    <p>پیش‌نمایش چیزی چاپ نمی‌کند. «تحویل به صف ویندوز» به معنی تأیید خروج کاغذ نیست. برای فیش نامشخص، قبل از ارسال مجدد چاپگر و صف ویندوز را بررسی کنید.</p>
    {rows.length===0&&<p>فیشی در این نما نیست.</p>}
    {rows.map(({job,allowed})=><article className="panel" key={job.id}>
      <h2>{job.output.kind==='call-center'?'سرجمع کال‌سنتر':job.output.group.name} · سفارش <bdi>{job.output.code}</bdi></h2>
      <p>{labels[job.state]} · {job.destination.name} — {job.destination.width===58?'۵۸':'۸۰'} میلی‌متر{job.fallback?' — مقصد پشتیبان':''}</p>
      {job.templateVersion&&<p>شناسهٔ نسخهٔ قالب: <bdi>{job.templateVersion}</bdi></p>}
      {job.message&&<p>{job.message}</p>}
      {!allowed&&<p className="alert">شرایط سفارش اجازهٔ چاپ این فیش را نمی‌دهد.</p>}
      <QueuedReceipt job={job} allowed={allowed} />
      {allowed&&!job.reprintId&&(['blocked','failed','uncertain','submitted','confirmed','cancelled'].includes(job.state)||(job.state==='pending'&&!job.delivery))&&<form action={retry.bind(null,job.id)}><button className="btn" type="submit">{job.state==='submitted'||job.state==='confirmed'?'چاپ مجدد با همان نسخهٔ قالب':'ارسال مستقیم'}</button></form>}
    </article>)}
  </>;
}
