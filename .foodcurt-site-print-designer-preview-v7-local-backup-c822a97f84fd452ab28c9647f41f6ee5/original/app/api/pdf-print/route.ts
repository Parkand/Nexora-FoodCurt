import { actor } from '@/server/session';
import { kioskOnBranch } from '@/server/kiosk-device';
import { db } from '@/server/db';
import { readPrintSettings } from '@/server/site-print';
import { pdfCatalog, pdfRules, pdfVersion, pdfVersions, savePdf, savePdfRules } from '@/server/pdf-print';
import { keyOk } from '@/domain/pdf-print';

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
    if(input?.action==='template')return json(await savePdf(input));
    if(input?.action==='rules')return json(await savePdfRules(input,await readPrintSettings()));
    return json({error:'عملیات معتبر نیست.'},400);
  }catch(error){const msg=error instanceof Error?error.message:'';return json({error:/[\u0600-\u06ff]/u.test(msg)?msg:'ذخیره انجام نشد.'},400);}
}
