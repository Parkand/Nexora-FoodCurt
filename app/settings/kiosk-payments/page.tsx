import {requireRole} from '@/server/workspace';
import {channels,methods,paymentOptions,readPaymentSettings,savePaymentSettings,type PaymentSettings} from '@/server/channel-payments';
import {revalidatePath} from 'next/cache';
export const dynamic='force-dynamic';
async function save(form:FormData){
  'use server';
  await requireRole(['manager']);
  const values={} as PaymentSettings;
  for(const channel of channels){
    values[channel]=Object.fromEntries(methods.map(method=>[method,form.get(`${channel}:${method}`)==='on'])) as PaymentSettings[typeof channel];
  }
  await savePaymentSettings(values);
  revalidatePath('/settings/kiosk-payments');
}
export default async function Page(){
  await requireRole(['manager']);
  const config=await readPaymentSettings();
  return <section className="panel" dir="rtl"><h1>تنظیمات پرداخت سایت و کیوسک</h1><p>این صفحه انتخاب‌ها را ذخیره می‌کند؛ هنوز روش‌های قابل استفاده در تسویه را تغییر نمی‌دهد.</p><form action={save}>
    {channels.map(channel=><fieldset key={channel}><legend>{channel==='site'?'سایت':'کیوسک'}</legend>{methods.map(method=><label key={method} style={{display:'block',marginBlock:'.5rem'}}><input type="checkbox" name={`${channel}:${method}`} defaultChecked={config[channel][method]}/> {paymentOptions[method]}</label>)}</fieldset>)}
    <p>کارت‌خوان پیک برای سفارش حضوری قابل استفاده نیست.</p><button className="btn" type="submit">ذخیرهٔ تنظیمات</button>
  </form><p><a href="/settings">بازگشت به تنظیمات</a></p></section>;
}
