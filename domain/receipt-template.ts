import type { SitePrintOutput } from './site-print-plan';
export const receiptKinds = ['call-center','kitchen'] as const;
export type ReceiptKind = typeof receiptKinds[number];
export const receiptFields = { date:'تاریخ سفارش', stall:'نام غرفه', ticketVersion:'نسخهٔ فیش غرفه', fee:'هزینهٔ ارسال', mode:'روش تحویل', paid:'وضعیت پرداخت' };
export type ReceiptField = keyof typeof receiptFields;
export const optionalFields: Record<ReceiptKind, ReceiptField[]> = {'call-center':['date','stall','ticketVersion','fee','mode','paid'],kitchen:['date','stall','ticketVersion']};
export type ReceiptTemplates = Record<ReceiptKind, ReceiptField[]>;
export const defaultTemplates: ReceiptTemplates = optionalFields;
export function parseTemplates(value:unknown):ReceiptTemplates {
  if(!value || typeof value!=='object' || Array.isArray(value) || Object.keys(value).length!==2) throw Error('ساختار قالب‌ها معتبر نیست.');
  const src=value as Record<ReceiptKind,unknown>;
  const kind=(k:ReceiptKind)=>{
    const raw=src[k];
    if(!Array.isArray(raw) || raw.length>optionalFields[k].length || new Set(raw).size!==raw.length || raw.some(v=>!optionalFields[k].includes(v))) throw Error('فیلدهای اختیاری قالب معتبر نیستند.');
    return optionalFields[k].filter(f=>raw.includes(f));
  };
  return {'call-center':kind('call-center'),kitchen:kind('kitchen')};
}
export type ReceiptRow = { style:'title'|'strong'|'body'|'group'; text:string };
const nf=new Intl.NumberFormat('fa-IR');
const dates=new Intl.DateTimeFormat('fa-IR',{timeZone:'Asia/Tehran',dateStyle:'short',timeStyle:'short'});
export function receiptRows(output:SitePrintOutput,fields=defaultTemplates[output.kind]):ReceiptRow[] {
  const rows:ReceiptRow[]=[];
  const add=(style:ReceiptRow['style'],text:string)=>rows.push({style,text});
  const has=(f:ReceiptField)=>fields.includes(f);
  add('title',output.kind==='kitchen'?'فیش پخت آشپزخانه':'سرجمع کال‌سنتر');
  add('strong',`سفارش: \u2066${output.code}\u2069`);
  const at=new Date(output.created);
  if(has('date')&&!Number.isNaN(at.getTime())) add('body',dates.format(at));
  for(const group of output.kind==='kitchen'?[output.group]:output.groups){
    const heading=[has('stall')?group.name:'',has('ticketVersion')?`نسخه ${nf.format(group.version)}`:''].filter(Boolean).join(' · ');
    if(heading) add('group',heading);
    for(const item of group.items) add('body',`${nf.format(item.qty)} × ${item.title}`);
  }
  if(output.kind==='call-center'){
    add('strong',`جمع کل: ${nf.format(output.total)} تومان`);
    if(has('fee')&&output.fee!==undefined) add('body',`هزینهٔ ارسال: ${nf.format(output.fee)} تومان`);
    if(has('mode')) add('body',output.mode==='delivery'?'ارسال':'تحویل حضوری');
    if(has('paid')) add('body',output.paid===true?'پرداخت تأیید شده':output.paid===false?'پرداخت تأیید نشده':'وضعیت پرداخت نامشخص');
  }
  return rows;
}
export const sampleReceipt:SitePrintOutput & {kind:'call-center'}={kind:'call-center',code:'DEMO',created:'2026-12-16T09:00:00Z',groups:[{stall:'sample',name:'غرفه نمونه',version:2,items:[{qty:2,title:'چلوکباب مخصوص'},{qty:1,title:'سالاد فصل'}]}],total:420000,fee:20000,mode:'delivery',paid:true};
