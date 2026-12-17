import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { tx, db, put } from './db';
import { printAllowed } from './site-print';
import { pdfVersion } from './pdf-print';
import type { PrintJob } from '../domain/print-job';
import type { Order } from '../domain/types';
const kind='site-print-job';

async function send(job:PrintJob):Promise<'submitted'|'failed'|'uncertain'>{
  let encoded:string|undefined;
  if(job.pdf){
    try{
      const saved=await pdfVersion(db,job.pdf.id,job.pdf.revision);
      if(!saved||saved.width!==job.destination.width)return 'failed';
      const load=createRequire(join(process.cwd(),'package.json'));
      const {render}=load(join(process.cwd(),'tools','foodcurt-pdfme','render.cjs')) as {render:(template:unknown,fields:Record<string,string>)=>Promise<Uint8Array>};
      const bytes=await render(saved.template,job.pdf.fields);
      if(!bytes.length||bytes.length>8*1024*1024)return 'failed';
      encoded=Buffer.from(bytes).toString('base64');
    }catch(error){console.error('FoodCurt PDF renderer:',error instanceof Error?error.name:'error');return 'failed';}
  }
  return new Promise(resolve=>{
    const shell=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
    const script=join(process.cwd(),'tools','foodcurt-print',job.pdf?'Send-PdfReceipt.ps1':'Send-Receipt.ps1');
    const proc=spawn(shell,['-NoLogo','-NoProfile','-NonInteractive','-File',script],{windowsHide:true,stdio:['pipe','ignore','pipe']});
    const timeout=setTimeout(()=>proc.kill(),45000);
    proc.stderr.resume();
    proc.stdin.on('error',()=>{});
    proc.on('error',()=>{clearTimeout(timeout);resolve('failed');});
    proc.on('close',code=>{clearTimeout(timeout);resolve(code===0?'submitted':code===3?'failed':'uncertain');});
    proc.stdin.end(JSON.stringify({id:job.id,width:job.destination.width,printer:job.destination.printer,rows:job.rows,pdf:encoded}),'utf8');
  });
}

export async function windowsPrintTick(){
  if(process.platform!=='win32') return;
  const job=await tx(async client=>{
    if(!(await client.query('SELECT pg_try_advisory_xact_lock(8284106) AS ok')).rows[0].ok) return;
    await client.query(`UPDATE objects SET data=data||'{"state":"uncertain","message":"ارسال قبلی ناتمام است؛ قبل از تکرار صف ویندوز را بررسی کنید."}'::jsonb WHERE kind=$1 AND data->>'state'='sending' AND data->>'claimedAt'<$2`,[kind,new Date(Date.now()-120000).toISOString()]);
    // One in-flight request only. Never automatically retry an ambiguous spooler result.
    if((await client.query(`SELECT 1 FROM objects WHERE kind=$1 AND data->>'state'='sending' LIMIT 1`,[kind])).rowCount) return;
    const candidate=(await client.query(`SELECT id,data FROM objects WHERE kind=$1 AND data->>'delivery' IN ('windows','windows-pdf') AND data->>'state'='pending' ORDER BY data->>'created',id LIMIT 1`,[kind])).rows[0];
    if(!candidate) return;
    const source=(await client.query('SELECT data FROM orders WHERE id=$1 FOR SHARE',[candidate.data.orderId])).rows[0]?.data as Order|undefined;
    const item=(await client.query(`SELECT data FROM objects WHERE kind=$1 AND id=$2 AND data->>'state'='pending' FOR UPDATE`,[kind,candidate.id])).rows[0]?.data as PrintJob|undefined;
    if(!item) return;
    if(!printAllowed(item,source,Boolean(item.parent))){await put(client,kind,item.id,{...item,state:'cancelled',message:'شرایط سفارش برای ارسال این فیش معتبر نیست.'});return;}
    if(!item.destination.printer||(!item.pdf&&!item.rows?.length)|| (item.delivery==='windows-pdf'&&!item.pdf)){await put(client,kind,item.id,{...item,state:'blocked',message:'چاپگر یا قالب فیش تعیین نشده است.'});return;}
    const next:PrintJob={...item,state:'sending',claimedAt:new Date().toISOString(),attempts:(item.attempts??0)+1};
    await put(client,kind,item.id,next);
    return next;
  });
  if(!job) return;
  let state:'submitted'|'failed'|'uncertain';
  try {state=await send(job);} catch {state='uncertain';}
  const message=state==='submitted'?'به صف چاپ ویندوز تحویل شد؛ خروج کاغذ تأیید نشده است.':state==='failed'?'چاپگر، درایور، اندازهٔ کاغذ یا امکان اجرای سرویس چاپ را بررسی کنید.':'نتیجهٔ ارسال نامشخص است؛ قبل از تکرار صف ویندوز و فیش کاغذی را بررسی کنید.';
  await db.query(`UPDATE objects SET data=data||$3::jsonb WHERE kind=$1 AND id=$2 AND data->>'state'='sending' AND data->>'claimedAt'=$4`,[kind,job.id,JSON.stringify({state,message,finishedAt:new Date().toISOString()}),job.claimedAt]);
}
