import type { Order } from './types';
import type { SitePrintOutput } from './site-print-plan';
import { resolvePrintRoute, type PrintSettings } from './print-routing';

export const fields = { orderCode:'شماره سفارش', orderedAt:'زمان ثبت (تهران)', stallName:'نام غرفه‌ها', totalAmount:'جمع کل (تومان)', deliveryFee:'هزینه ارسال (تومان)', paymentState:'وضعیت پرداخت', itemsTable:'جدول اقلام: غرفه، نام، تعداد' };
export const pluginTypes = ['text','multiVariableText','image','line','rectangle','ellipse','table','qrcode','code128'] as const;
export type Width = 58|80;
export type Event = 'kitchen-start'|'manual-kitchen'|'manual-summary';
export type Rule = {template:string; revision:number; event:Event; destination:string; stall:string; payment:'any'|'paid'|'unpaid'; mode:''|Order['mode']; enabled:boolean};
export const events: Event[] = ['kitchen-start','manual-kitchen','manual-summary'];
export const orderModes = ['pickup','delivery'] as const;
export const blank = (width:Width,height=160) => ({basePdf:{width,height,padding:[3,3,3,3]},schemas:[[]]});
export const keyOk = (x:unknown):x is string => typeof x==='string' && /^[a-zA-Z0-9_-]{1,100}$/.test(x);
export function cleanTemplate(raw:unknown,width:Width) {
  const bad=():never=>{throw new Error('ابعاد، نام، مقدار یا نوع یکی از آبجکت‌های قالب معتبر نیست.');};
  const o=raw as ReturnType<typeof blank> & {schemas:Record<string,unknown>[][]};
  if(!o||!o.basePdf||o.basePdf.width!==width||!Number.isFinite(o.basePdf.height)||o.basePdf.height<60||o.basePdf.height>350||!Array.isArray(o.schemas)||o.schemas.length<1||o.schemas.length>10) return bad();
  const names=new Set<string>();
  const schemas=(o.schemas as Record<string,unknown>[][]).map(page=>{
    if(!Array.isArray(page)||page.length>80)return bad();
    return page.map(s=>{
      const finite=(n:unknown,min:number,max:number)=>typeof n==='number'&&Number.isFinite(n)&&n>=min&&n<=max;
      if(!s||typeof s!=='object'||typeof s.name!=='string'||!s.name.trim()||s.name.length>100||Object.hasOwn(Object.prototype,s.name)||!pluginTypes.some(t=>t===s.type)||names.has(s.name)||!finite(s.width,0.1,width)||!finite(s.height,0.1,o.basePdf.height))return bad();
      const p=s.position as {x:number;y:number}|undefined;
      if(!p||!finite(p.x,0,width)||!finite(p.y,0,o.basePdf.height)||p.x+Number(s.width)>width+0.1||p.y+Number(s.height)>o.basePdf.height+0.1)return bad();
      if(s.type==='image'&&s.content!=null&&s.content!==''&&(typeof s.content!=='string'||!/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(s.content)))return bad();
      if(Object.hasOwn(fields,s.name)&&(s.name==='itemsTable'?s.type!=='table'||!Array.isArray(s.head)||s.head.length!==3:!['text','qrcode','code128'].includes(String(s.type))))return bad();
      names.add(s.name);
      // Split state belongs to the generator, not to a saved design.
      const {__bodyRange: _range,__isSplit: _split,...schema}=s;
      return schema;
    });
  });
  return {...blank(width,o.basePdf.height),schemas};
}
export function matchPdfRule(rules:Rule[],event:Event,order:Order,output:SitePrintOutput){
  const active=rules.filter(r=>r.enabled&&r.event===event);
  return {managed:active.length>0,rule:active.find(r=>(!r.stall||(output.kind==='kitchen'&&r.stall===output.group.stall))&&(!r.mode||r.mode===order.mode)&&(r.payment==='any'||(r.payment==='paid')===(order.paid===true)))};
}
export function pdfDestination(s:PrintSettings,rule:Pick<Rule,'destination'>,output:SitePrintOutput){
  const destination=s.destinations.find(d=>d.id===rule.destination&&d.enabled);
  return rule.destination==='@stall'&&output.kind==='kitchen'?resolvePrintRoute(s,output.group.stall):destination?{destination,fallback:false}:null;
}
export function pdfValues(out:SitePrintOutput,order:Order){
  const groups=out.kind==='kitchen'?[out.group]:out.groups;
  return {orderCode:out.code,orderedAt:new Intl.DateTimeFormat('fa-IR',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Tehran'}).format(new Date(out.created)),stallName:groups.map(g=>g.name).join('، '),...(out.kind==='call-center'?{totalAmount:out.total.toLocaleString('fa-IR'),deliveryFee:(out.fee??0).toLocaleString('fa-IR')}:{}),paymentState:order.paid===true?'پرداخت‌شده':'پرداخت‌نشده',itemsTable:JSON.stringify(groups.flatMap(g=>g.items.map(i=>[g.name,i.title,i.qty.toLocaleString('fa-IR')])))};
}
