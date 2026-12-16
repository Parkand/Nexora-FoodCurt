"use client";

import { useState, useTransition } from 'react';
import ReceiptTemplatesEditor from './ReceiptTemplatesEditor';
import { emptyRoute, type PrintRoute, type PrintSettings } from '@/domain/print-routing';

export default function PrintSettingsEditor({ initial, stalls, save }: { initial: PrintSettings; stalls: {id:string; name:string}[]; save: (value: PrintSettings) => Promise<{settings?: PrintSettings; error?:string}> }) {
  const [settings, set] = useState(initial);
  const [message, feedback] = useState('');
  const [pending, start] = useTransition();
  function editor(value:PrintRoute, update:(route:PrintRoute)=>void) {
    return <>
      <label>مقصد اصلی <select value={value.primary} onChange={e => { const primary=e.target.value; update({primary, fallback:primary && value.fallback!==primary ? value.fallback : ''}); }}>
        <option value="">بدون مقصد</option>{settings.destinations.map(d => <option key={d.id} value={d.id}>{d.name || 'بدون نام'}{d.enabled?'':' (غیرفعال)'}</option>)}
      </select></label>{' '}
      <label>پشتیبان <select value={value.fallback} disabled={!value.primary} onChange={e => update({...value,fallback:e.target.value})}>
        <option value="">بدون پشتیبان</option>{settings.destinations.filter(d=>d.id!==value.primary).map(d => <option key={d.id} value={d.id}>{d.name || 'بدون نام'}{d.enabled?'':' (غیرفعال)'}</option>)}
      </select></label>
    </>;
  }
  function remove(id:string) {
    const clean = (r:PrintRoute):PrintRoute => r.primary===id ? {primary:r.fallback,fallback:''} : r.fallback===id ? {...r,fallback:''} : r;
    set({...settings,destinations:settings.destinations.filter(d=>d.id!==id),summary:clean(settings.summary),kitchen:clean(settings.kitchen),stalls:Object.fromEntries(Object.entries(settings.stalls).map(([k,v])=>[k,clean(v)]))});
  }
  return <form onSubmit={e=>{ e.preventDefault(); feedback(''); start(async()=>{try {const result=await save(settings); if (result.settings) set(result.settings); feedback(result.error ?? 'تنظیمات چاپ ذخیره شد.');} catch {feedback('ذخیره انجام نشد؛ دوباره تلاش کنید.');} });}}>
    <fieldset disabled={pending} style={{border:0,padding:0,margin:0,display:'grid',gap:'1rem'}}>
      <section className="panel"><h2>۱. مقصدهای چاپ</h2><p>نام دقیق چاپگر نصب‌شده در ویندوز را وارد کنید. عرض کاغذ باید در درایور همان چاپگر هم تعریف شده باشد.</p>
        {settings.destinations.map((d,i)=><fieldset key={d.id} style={{marginBlock:'.5rem'}}><legend>مقصد {i+1}</legend>
          <label>نام <input required maxLength={80} value={d.name} onChange={e=>set({...settings,destinations:settings.destinations.map(x=>x.id===d.id?{...x,name:e.target.value}:x)})}/></label>{' '}
          <label>نام دقیق چاپگر ویندوز <input maxLength={240} placeholder="Windows printer name" dir="auto" value={d.printer??''} onChange={e=>set({...settings,destinations:settings.destinations.map(x=>x.id===d.id?{...x,printer:e.target.value}:x)})}/></label>{' '}
          <label>عرض کاغذ <select value={d.width} onChange={e=>set({...settings,destinations:settings.destinations.map(x=>x.id===d.id?{...x,width:e.target.value==='58'?58:80}:x)})}><option value="58">۵۸ میلی‌متر</option><option value="80">۸۰ میلی‌متر</option></select></label>{' '}
          <label><input type="checkbox" checked={d.enabled} onChange={e=>set({...settings,destinations:settings.destinations.map(x=>x.id===d.id?{...x,enabled:e.target.checked}:x)})}/> فعال</label>{' '}
          <button type="button" className="btn" onClick={()=>remove(d.id)}>حذف مقصد</button>
        </fieldset>)}
        <button type="button" className="btn" disabled={settings.destinations.length>=40} onClick={()=>set({...settings,destinations:[...settings.destinations,{id:crypto.randomUUID(),name:'',width:80,enabled:true}]})}>افزودن مقصد</button>
      </section>
      <section className="panel"><h2>۲. مسیر ارسال فیش سفارش سایت</h2><p>اگر مقصد اصلی در تنظیمات غیرفعال باشد، مقصد پشتیبان فعال انتخاب می‌شود. خطا یا نتیجهٔ نامشخص چاپگر در صف ثبت می‌شود؛ ارسال نامشخص خودکار تکرار نمی‌شود.</p>
        <fieldset><legend>سرجمع کال‌سنتر</legend>{editor(settings.summary,summary=>set({...settings,summary}))}</fieldset>
        <fieldset><legend>پیش‌فرض آشپزخانه</legend>{editor(settings.kitchen,kitchen=>set({...settings,kitchen}))}</fieldset>
        {stalls.map(stall=>{const custom=Object.hasOwn(settings.stalls,stall.id);return <fieldset key={stall.id}><legend>{stall.name}</legend>
          <label><input type="checkbox" checked={custom} onChange={e=>{const entries={...settings.stalls};if(e.target.checked) entries[stall.id]={...settings.kitchen};else delete entries[stall.id];set({...settings,stalls:entries});}}/> مسیر اختصاصی غرفه</label>{' '}
          {custom && editor(settings.stalls[stall.id] ?? emptyRoute,route=>set({...settings,stalls:{...settings.stalls,[stall.id]:route}}))}
        </fieldset>;})}
      </section>
      <ReceiptTemplatesEditor value={settings.templates} update={templates=>set(current=>({...current,templates}))}/>
      <button className="action" type="submit">{pending?'در حال ذخیره…':'ذخیره تنظیمات چاپ'}</button>
    </fieldset>
    <p role="status">{message}</p>
  </form>;
}
