import { Designer } from '@pdfme/ui';
import { blank,fields,type Rule,type Width } from '../../domain/pdf-print';
import { font,plugins } from './plugins';

type Entry={id:string;name:string;width:Width;revision:number};
const get=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const select=get<HTMLSelectElement>('catalog'), name=get<HTMLInputElement>('name'), save=get<HTMLButtonElement>('save');
let designer:Designer|undefined, current:Entry|undefined, width:Width=80, dirty=false, busy=false;
let data:{catalog:Entry[];versions:Entry[];route:{revision:number;rules:Rule[]};destinations:{id:string;name:string;enabled:boolean;printer?:string;width:Width}[];stalls:{id:string;name:string}[]};
const api=async (query='',payload?:unknown)=>{
  const res=await fetch(`/api/pdf-print${query}`,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store'});
  const value=await res.json();if(!res.ok)throw new Error(value.error||'درخواست انجام نشد.');return value;
};
const options=(el:HTMLSelectElement,list:[string,string][],value='')=>{el.replaceChildren(...list.map(([v,t])=>new Option(t,v)));el.value=value;};
function catalog(){options(select,[['','انتخاب کنید'],...data.catalog.map((e):[string,string]=>[e.id,`${e.name} (${e.width}mm · v${e.revision})`])],current?.id??'');}
function edit(template:ReturnType<Designer['getTemplate']>,entry?:Entry){
  designer?.destroy();designer=new Designer({domContainer:get('designer'),template,plugins,options:{font,lang:'en'}});
  current=entry;dirty=false;save.disabled=false;
  designer.onChangeTemplate(()=>{dirty=true;get('notice').textContent='تغییر ذخیره‌نشده';});
  designer.onSaveTemplate(()=>save.click());
  get<HTMLButtonElement>('preview')?.removeAttribute('disabled');
}
get('preview')?.addEventListener('click',()=>{
  if(designer&&!busy) document.dispatchEvent(new CustomEvent('foodcurt:receipt-preview',{detail:designer.getTemplate()}));
});
const run=(action:()=>Promise<void>,id='notice')=>async()=>{
  if(busy)return;busy=true;get(id).textContent='…';
  try{await action();}catch(e){get(id).textContent=e instanceof Error?e.message:'عملیات انجام نشد.';}finally{busy=false;}
};
const discard=()=>!dirty||confirm('تغییرات ذخیره نشده‌اند. ادامه می‌دهید؟');
get('open-approved')?.addEventListener('click',()=>{if(!busy&&discard())void run(async()=>{
  const preset=get<HTMLSelectElement>('approved-preset');
  const id=preset.value;
  const label=preset.selectedOptions[0]?.textContent??'';
  if(!/^(Booth|CallCenter|Kiosk|Kitchen|Courier)-(DineIn|Takeaway|Pickup|Delivery)-(New|Edited|Return|ReturnFull|Reprint|Cancel|Unclaimed|Collect|Paid)$/.test(id))throw new Error('یک طرح نمونه انتخاب کنید.');
  const response=await fetch(`/foodcurt-pdfme/approved-v9/${id}.json`);
  if(!response.ok)throw new Error('فایل طرح نمونه در دسترس نیست.');
  const template=await response.json();
  edit(template);width=80;name.value=label;select.value='';save.disabled=true;
  get('notice').textContent=`${label} · دادهٔ نمونه`;
})();});
get('open').onclick=()=>{if(discard())void run(async()=>{
  const e=data.catalog.find(v=>v.id===select.value);if(!e)throw new Error('قالب را انتخاب کنید.');
  const v=await api(`?id=${encodeURIComponent(e.id)}&revision=${e.revision}`);width=e.width;name.value=e.name;edit(v.template,e);get('notice').textContent=`${e.name} · v${e.revision}`;
})();};
get('create').onclick=()=>{if(discard())void run(async()=>{
  width=Number(get<HTMLSelectElement>('width').value) as Width;const h=Number(get<HTMLInputElement>('height').value);
  if(!Number.isFinite(h)||h<60||h>350)throw new Error('ارتفاع باید بین ۶۰ تا ۳۵۰ میلی‌متر باشد.');
  name.value='';edit(blank(width,h) as ReturnType<Designer['getTemplate']>);catalog();get('notice').textContent='صفحهٔ خالی جدید';
})();};
save.onclick=run(async()=>{
  if(!designer||save.disabled)return;
  const old=designer;old.onChangeTemplate(()=>{dirty=true;});dirty=false;
  try{
    const v=await api('',{action:'template',id:current?.id,revision:current?.revision,width,name:name.value,template:old.getTemplate()});
    const {template:_,...entry}=v;current=entry;data.catalog=[...data.catalog.filter(e=>e.id!==entry.id),entry];data.versions.unshift(entry);catalog();renderRules();get('notice').textContent=`نسخه ${entry.revision} ذخیره شد${dirty?'؛ تغییرات بعدی هنوز ذخیره نشده‌اند.':'؛ چاپ فعال نشد.'}`;
  }catch(e){dirty=true;throw e;}
});
function renderRules(){
  const root=get('rules');root.replaceChildren();
  const ev:[Rule['event'],string][]=[['kitchen-start','شروع پخت (خودکار)'],['manual-kitchen','درخواست دستی فیش غرفه'],['manual-summary','درخواست دستی خلاصه سفارش']];
  data.route.rules.forEach((r,i)=>{
    const row=document.createElement('div');root.append(row);
    function add<T extends HTMLElement>(title:string,el:T){const label=document.createElement('label');label.append(title,' ',el);row.append(label);return el;}
    function menu(title:string,list:[string,string][],value:string,change:(v:string)=>void){const s=add(title,document.createElement('select'));if(value&&!list.some(([id])=>id===value))list.push([value,'مقصد / نسخه موجود نیست']);options(s,list,value);s.onchange=()=>change(s.value);}
    const on=add('فعال',document.createElement('input'));on.type='checkbox';on.checked=r.enabled;on.onchange=()=>{r.enabled=on.checked;};
    menu('نسخه قالب',[['','انتخاب کنید'],...data.versions.map((v):[string,string]=>[`${v.id}:${v.revision}`,`${v.name} · v${v.revision} (${v.width}mm)`])],r.template?`${r.template}:${r.revision}`:'',v=>{const [id,n]=v.split(':');r.template=id;r.revision=Number(n);});
    menu('رویداد',ev,r.event,v=>{r.event=v as Rule['event'];if(v==='manual-summary'){r.stall='';if(r.destination==='@stall')r.destination='';}renderRules();});
    menu('مقصد',[['','انتخاب کنید'],...(r.event==='manual-summary'?[]:[['@stall','چاپگر همان غرفه'] as [string,string]]),...data.destinations.map((d):[string,string]=>[d.id,`${d.name} · ${d.width}mm${d.enabled&&d.printer?'':' (آماده نیست)'}`])],r.destination,v=>{r.destination=v;});
    if(r.event!=='manual-summary')menu('غرفه',[['','همه'],...data.stalls.map((s):[string,string]=>[s.id,s.name||s.id])],r.stall,v=>{r.stall=v;});
    menu('پرداخت',[['any','بدون شرط'],['paid','پرداخت‌شده'],['unpaid','پرداخت‌نشده']],r.payment,v=>{r.payment=v as Rule['payment'];});
    menu('نوع سفارش',[['','همه'],['pickup','تحویل حضوری'],['delivery','ارسال']],r.mode,v=>{r.mode=v as Rule['mode'];});
    for(const [text,move] of [['↑',-1],['↓',1],['حذف',0]] as const){const b=document.createElement('button');b.textContent=text;b.disabled=move!==0&&!data.route.rules[i+move];b.onclick=()=>{if(move===0)data.route.rules.splice(i,1);else [data.route.rules[i],data.route.rules[i+move]]=[data.route.rules[i+move],r];renderRules();};row.append(b);}
  });
}
get('add').onclick=()=>{if(!data||busy||!data.versions.length||data.route.rules.length>=40)return;const v=data.versions[0];data.route.rules.push({enabled:false,template:v.id,revision:v.revision,event:'kitchen-start',destination:'@stall',stall:'',payment:'any',mode:''});renderRules();};
get('saveRules').onclick=run(async()=>{data.route=await api('',{action:'rules',...data.route});renderRules();get('ruleNotice').textContent=' قوانین ذخیره شدند.';},'ruleNotice');
for(const [key,label] of Object.entries(fields)){const li=document.createElement('li'), code=document.createElement('code');code.textContent=key;li.append(label,' — ',code);get('fields').append(li);}
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});
void run(async()=>{data=await api();catalog();renderRules();get('notice').textContent='یک قالب باز کنید یا صفحهٔ خالی بسازید.';})();
