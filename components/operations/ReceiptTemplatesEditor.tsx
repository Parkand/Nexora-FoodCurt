'use client';
import { useState } from 'react';
import { defaultTemplates, optionalFields, parseTemplates, receiptFields, receiptKinds, receiptRows, sampleReceipt, type ReceiptKind, type ReceiptTemplates } from '@/domain/receipt-template';
import { ReceiptFrame, receiptHtml } from './SitePrintPilot';
export default function ReceiptTemplatesEditor({value,update}:{value?:ReceiptTemplates;update:(value:ReceiptTemplates)=>void}){
  const [kind,setKind]=useState<ReceiptKind>('call-center');
  const [width,setWidth]=useState<58|80>(80);
  const [message,setMessage]=useState('');
  const templates=value??defaultTemplates;
  const sample=kind==='call-center'?sampleReceipt:{kind:'kitchen' as const,code:sampleReceipt.code,created:sampleReceipt.created,group:sampleReceipt.groups[0]};
  function exportJson(){
    const url=URL.createObjectURL(new Blob([JSON.stringify({format:'foodcurt-receipt-templates-v1',templates},null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='FoodCurt-ReceiptTemplates.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <section className="panel"><h2>۳. قالب‌های آمادهٔ رسید</h2>
    <p>شمارهٔ سفارش، نام غذا و تعداد همیشه روی فیش هستند. جمع کل هم در سرجمع ثابت است.</p>
    <label>نوع رسید <select value={kind} onChange={e=>setKind(e.target.value as ReceiptKind)}>{receiptKinds.map(k=><option key={k} value={k}>{k==='kitchen'?'فیش پخت آشپزخانه':'سرجمع کال‌سنتر'}</option>)}</select></label>
    <fieldset><legend>فیلدهای اختیاری</legend>{optionalFields[kind].map(field=><label key={field} style={{display:'block'}}><input type="checkbox" checked={templates[kind].includes(field)} onChange={e=>update({...templates,[kind]:e.target.checked?[...templates[kind],field]:templates[kind].filter(f=>f!==field)})}/> {receiptFields[field]}</label>)}</fieldset>
    <label>عرض پیش‌نمایش <select value={width} onChange={e=>setWidth(e.target.value==='58'?58:80)}><option value={58}>۵۸ میلی‌متر</option><option value={80}>۸۰ میلی‌متر</option></select></label>
    <ReceiptFrame html={receiptHtml(receiptRows(sample,templates[kind]),true,width)} width={width} />
    <button type="button" className="btn" onClick={()=>update({...templates,[kind]:defaultTemplates[kind]})}>برگرداندن قالب پیش‌فرض</button>{' '}
    <button type="button" className="btn" onClick={exportJson}>خروجی JSON قالب‌ها</button>{' '}
    <label>ورود قالب‌ها <input type="file" accept=".json,application/json" onChange={async e=>{
      const file=e.currentTarget.files?.[0]; e.currentTarget.value=''; if(!file)return;
      try {if(file.size>10000)throw Error();const data=JSON.parse(await file.text());if(data.format!=='foodcurt-receipt-templates-v1')throw Error();update(parseTemplates(data.templates));setMessage('قالب‌ها وارد شدند. برای فعال‌سازی، تنظیمات را ذخیره کنید.');} catch {setMessage('فایل قالب معتبر نیست.');}
    }}/></label>
    <p role="status">{message}</p>
  </section>;
}
