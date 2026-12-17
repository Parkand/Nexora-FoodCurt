import { actor } from '@/server/session';
import { kioskOnBranch } from '@/server/kiosk-device';
import { db } from '@/server/db';
import { readPrintSettings } from '@/server/site-print';
import { pdfCatalog, pdfRules, pdfVersion, pdfVersions, savePdf, savePdfRules } from '@/server/pdf-print';
import { keyOk, cleanTemplate } from '@/domain/pdf-print';
import { getBuiltinModule } from 'node:process';
import { join } from 'node:path';

const previewFields = {
  orderCode:'A-1042', orderedAt:'۱۴۰۵/۰۹/۲۵، ۱۴:۰۲', stallName:'غرفه نمونه',
  totalAmount:'۳۸۵٬۰۰۰', deliveryFee:'۲۵٬۰۰۰', paymentState:'پرداخت‌شده',
  itemsTable:JSON.stringify([['غرفه نمونه','چلو جوجه کباب','۲'],['غرفه نمونه','نوشیدنی','۱'],['غرفه نمونه','سالاد فصل','۱']]),
};
async function preview(input:{width?:unknown;template?:unknown}){
  if(input.width!==58&&input.width!==80)return json({error:'عرض قالب معتبر نیست.'},400);
  const template=cleanTemplate(input.template,input.width);
  try{
    const load=getBuiltinModule('node:module').createRequire(join(process.cwd(),'package.json'));
    const {render}=load(join(process.cwd(),'tools','foodcurt-pdfme','render.cjs')) as {render:(template:unknown,fields:Record<string,string>)=>Promise<Uint8Array>};
    const bytes=Buffer.from(await render(template,previewFields));
    if(!bytes.length||bytes.length>8*1024*1024)return json({error:'اندازهٔ پیش‌نمایش بیش از حد مجاز است.'},422);
    return new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Disposition':'inline; filename="receipt-preview.pdf"','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  }catch(error){
    console.error('[FoodCurt PDF preview]', error);
    return json({error:'ساخت PDF ممکن نشد. محتوای فیلدها، تصاویر یا اندازهٔ عناصر را بررسی کنید.'},422);
  }
}

const json=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
async function allowed(){return kioskOnBranch()&&(await actor())?.role==='manager';}
export async function GET(req:Request){
  if(!await allowed())return json({error:'دسترسی فقط برای مدیر شعبه مجاز است.'},403);
  const q=new URL(req.url).searchParams, id=q.get('id'), revision=Number(q.get('revision'));
  if(keyOk(id)&&revision>0&&Number.isSafeInteger(revision)){
    const v=await pdfVersion(db,id,revision);return v?json(v):json({error:'قالب پیدا نشد.'},404);
  }
  const [catalog,route,settings,stalls]=await Promise.all([pdfCatalog(),pdfRules(),readPrintSettings(),db.query("SELECT id,data->>'name' AS name FROM objects WHERE kind='stall' AND coalesce(data->>'archivedAt','')='' ORDER BY data->>'name'")]);
  return json({catalog,versions:(await Promise.all(catalog.map(v=>pdfVersions(v.id)))).flat(),route,destinations:settings.destinations,stalls:stalls.rows});
}
export async function POST(req:Request){
  if(!await allowed())return json({error:'دسترسی فقط برای مدیر شعبه مجاز است.'},403);
  const origin=req.headers.get('origin');
  if(!origin||!URL.canParse(origin)||new URL(origin).host!==req.headers.get('host')||req.headers.get('content-type')?.split(';')[0]!=='application/json')return json({error:'منشأ درخواست معتبر نیست.'},403);
  try{
    const reader=req.body?.getReader(); if(!reader)return json({error:'درخواست خالی است.'},400);
    let size=0; const chunks:Uint8Array[]=[];
    for(;;){const {done,value}=await reader.read(); if(done)break; size+=value.byteLength; if(size>1500000){await reader.cancel();return json({error:'اندازه قالب بیش از حد مجاز است.'},413);}chunks.push(value);}
    const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if(input?.action==='preview')return await preview(input);
    if(input?.action==='template')return json(await savePdf(input));
    if(input?.action==='rules')return json(await savePdfRules(input,await readPrintSettings()));
    return json({error:'عملیات معتبر نیست.'},400);
  }catch(error){const msg=error instanceof Error?error.message:'';return json({error:/[\u0600-\u06ff]/u.test(msg)?msg:'ذخیره انجام نشد.'},400);}
}
