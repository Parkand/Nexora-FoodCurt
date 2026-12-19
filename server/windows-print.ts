import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { tx, db } from './db';
import { printAllowed, savePrintJob } from './site-print';
import { pdfVersion } from './pdf-print';
import type { PrintJob } from '../domain/print-job';
import type { Order } from '../domain/types';
import { errorName, logEvent } from './log';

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
    }catch(error){logEvent('error','pdf_render_failed',{errorName:errorName(error)});return 'failed';}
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
    await client.query(`UPDATE site_print_jobs SET state='uncertain',job=job||'{"state":"uncertain","message":"ارسال قبلی ناتمام است؛ قبل از تکرار صف ویندوز را بررسی کنید."}'::jsonb WHERE state='sending' AND claimed_at<$1::timestamptz`,[new Date(Date.now()-120000).toISOString()]);
    // One in-flight request only. Never automatically retry an ambiguous spooler result.
    if((await client.query(`SELECT 1 FROM site_print_jobs WHERE state='sending' LIMIT 1`)).rowCount) return;
    const candidate=(await client.query<{id:string;order_id:string|null}>(`SELECT id,order_id FROM site_print_jobs WHERE delivery IN ('windows','windows-pdf') AND state='pending' ORDER BY created_at,id LIMIT 1`)).rows[0];
    if(!candidate) return;
    const source=(await client.query<{data:Order}>('SELECT data FROM orders WHERE id=$1 FOR SHARE',[candidate.order_id])).rows[0]?.data;
    const item=(await client.query<{job:PrintJob}>(`SELECT job FROM site_print_jobs WHERE id=$1 AND state='pending' FOR UPDATE`,[candidate.id])).rows[0]?.job;
    if(!item) return;
    if(!printAllowed(item,source,Boolean(item.parent))){await savePrintJob(client,{...item,state:'cancelled',message:'شرایط سفارش برای ارسال این فیش معتبر نیست.'});return;}
    if(!item.destination.printer||(!item.pdf&&!item.rows?.length)|| (item.delivery==='windows-pdf'&&!item.pdf)){await savePrintJob(client,{...item,state:'blocked',message:'چاپگر یا قالب فیش تعیین نشده است.'});return;}
    const next:PrintJob={...item,state:'sending',claimedAt:new Date().toISOString(),attempts:(item.attempts??0)+1};
    await savePrintJob(client,next);
    return next;
  });
  if(!job) return;
  let state:'submitted'|'failed'|'uncertain';
  try {state=await send(job);} catch {state='uncertain';}
  const message=state==='submitted'?'به صف چاپ ویندوز تحویل شد؛ خروج کاغذ تأیید نشده است.':state==='failed'?'چاپگر، درایور، اندازهٔ کاغذ یا امکان اجرای سرویس چاپ را بررسی کنید.':'نتیجهٔ ارسال نامشخص است؛ قبل از تکرار صف ویندوز و فیش کاغذی را بررسی کنید.';
  await db.query(`UPDATE site_print_jobs SET state=$3,job=job||$2::jsonb WHERE id=$1 AND state='sending' AND claimed_at=$4::timestamptz`,[job.id,JSON.stringify({state,message,finishedAt:new Date().toISOString()}),state,job.claimedAt]);
}
