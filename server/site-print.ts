import { randomUUID } from 'node:crypto';
import { defaultTemplates, receiptKinds, receiptRows } from '../domain/receipt-template';
import { db, hash, put, tx, type Conn } from './db';
import { kioskOnBranch } from './kiosk-device';
import { insist } from '../domain/rules';
import type { Actor, Order } from '../domain/types';
import { defaultPrintSettings, resolvePrintRoute, validatePrintSettings } from '../domain/print-routing';
import { sitePrintPlan, type SitePrintOutput } from '../domain/site-print-plan';
import type { PrintJob } from '../domain/print-job';
import { pdfRules, pdfVersion } from './pdf-print';
import { matchPdfRule, pdfDestination, pdfValues, type Event } from '../domain/pdf-print';

const settingsKind = 'site-print-settings', jobKind = 'site-print-job';
const summaryKey = (value: Extract<SitePrintOutput,{kind:'call-center'}>) => JSON.stringify([value.groups.map(({stall,version,items})=>[stall,version,items]),value.total,value.fee,value.paid,value.mode]);
type Query = Pick<Conn, 'query'>;
export const canUsePrintDesk = (user: Actor) => kioskOnBranch() && ['manager', 'operations'].includes(user.role);
export async function readPrintSettings(client: Query = db) {
  return ((await client.query('SELECT data FROM objects WHERE kind=$1 AND id=$2', [settingsKind, 'main'])).rows[0]?.data ?? defaultPrintSettings) as typeof defaultPrintSettings;
}
export async function savePrintSettings(user: Actor, input: unknown) {
  insist(user.role === 'manager' && kioskOnBranch(), 'ویرایش تنظیمات چاپ فقط برای مدیر شعبه مجاز است.');
  const next = validatePrintSettings(input);
  return tx(async client => {
    await client.query('SELECT pg_advisory_xact_lock(8284105)');
    const current = await readPrintSettings(client);
    insist(next.revision === current.revision, 'تنظیمات تغییر کرده است؛ صفحه را تازه کنید.');
    next.revision++;
    for (const kind of receiptKinds) await client.query('INSERT INTO objects VALUES($1,$2,$3)', ['site-print-template-version', `${kind}:${next.revision}`, JSON.stringify({kind, revision:next.revision, renderer:1, fields:next.templates?.[kind] ?? defaultTemplates[kind]})]);
    await put(client, settingsKind, 'main', next);
    return next;
  });
}

async function loadPlan(client: Query, order: Order) {
  const { rows } = await client.query("SELECT id, data->>'name' AS name FROM objects WHERE kind='stall' AND id=ANY($1::text[])", [order.tickets.map(ticket => ticket.stall)]);
  return sitePrintPlan(order, Object.fromEntries(rows.map(({id, name}) => [id, name || id])));
}
export async function queuePrint(user: Actor, input: { id: string; rev: number; selection: string; routing: number }) {
  insist(canUsePrintDesk(user), 'دسترسی به صف چاپ مجاز نیست.');
  return tx(async client => {
    const order = (await client.query('SELECT data FROM orders WHERE id=$1 FOR UPDATE', [input.id])).rows[0]?.data as Order | undefined;
    insist(order && order.rev === input.rev, 'سفارش تغییر کرده است؛ دوباره بارگیری کنید.');
    const plan = await loadPlan(client, order);
    insist(plan, 'این فرم فقط برای سفارش سایت است.');
    const settings = await readPrintSettings(client);
    insist(settings.revision === input.routing, 'مسیرهای چاپ تغییر کرده‌اند؛ صفحه را تازه کنید.');
    const kitchen = plan.kitchens.find(item => `stall:${item.key}` === input.selection);
    insist(input.selection === 'all' || input.selection === 'summary' || (kitchen && kitchen.allowed), 'فیش انتخابی مجاز نیست.');
    const outputs = input.selection === 'all' ? [plan.summary, ...plan.kitchens.filter(k => k.allowed).map(k => k.output)] : [kitchen?.output ?? plan.summary];
    let queued = 0, existing = 0, unrouted = 0, excluded = 0;
    const {rules}=await pdfRules(client);
    for (const output of outputs) {
      const selection=matchPdfRule(rules,output.kind==='kitchen'?'manual-kitchen':'manual-summary',order,output);
      if(selection.managed&&!selection.rule){excluded++;continue;}
      const job = selection.rule?await insertPdfJob(client,order,output,settings,selection.rule,output.kind==='kitchen'?'manual-kitchen':'manual-summary'):await insertJob(client, order, output, settings);
      if (!job.routed) unrouted++;
      else if (job.inserted) queued++;
      else existing++;
    }
    return { queued, existing, unrouted, excluded, notReady: input.selection === 'all' ? plan.kitchens.filter(k => !k.allowed).length : 0 };
  });
}

async function insertJob(client:Conn,order:Order,output:SitePrintOutput,settings:typeof defaultPrintSettings){
  const stall=output.kind==='kitchen'?output.group.stall:undefined;
  const route=resolvePrintRoute(settings,stall);
  const started=order.tickets.find(t=>t.stall===stall)?.started;
  const key=output.kind==='call-center'?['summary',summaryKey(output)]:['kitchen',stall,output.group.version,started];
  const id=hash(JSON.stringify([order.id,...key]));
  const fields=settings.templates?.[output.kind]??defaultTemplates[output.kind];
  const templateVersion=`${output.kind}:${settings.revision}`;
  await client.query('INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT DO NOTHING',['site-print-template-version',templateVersion,JSON.stringify({kind:output.kind,revision:settings.revision,renderer:1,fields})]);
  const routed=Boolean(route?.destination.printer);
  const job:PrintJob={id,orderId:order.id,destination:route?.destination??{id:'',name:'بدون مقصد',width:80,enabled:false},fallback:route?.fallback??false,output,started,templateVersion,rows:receiptRows(output,fields),created:new Date().toISOString(),state:routed?'pending':'blocked',delivery:'windows'};
  // Keep existing jobs and their snapshots immutable on duplicate requests.
  const inserted=await client.query(`INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT(kind,id) DO NOTHING`,[jobKind,id,JSON.stringify(job)]);
  return {routed,inserted:!!inserted.rowCount};
}
async function insertPdfJob(client:Conn,order:Order,output:SitePrintOutput,settings:typeof defaultPrintSettings,rule:NonNullable<ReturnType<typeof matchPdfRule>['rule']>,event:Event){
  const v=await pdfVersion(client,rule.template,rule.revision);
  if(!v)return {routed:false,inserted:false};
  const route=pdfDestination(settings,rule,output);
  const routed=!!route?.destination.printer&&route.destination.width===v.width;
  const started=output.kind==='kitchen'?order.tickets.find(t=>t.stall===output.group.stall)?.started:undefined;
  const key=output.kind==='kitchen'?[output.group.stall,output.group.version,started]:[summaryKey(output)];
  // The same saved template and destination may be selected by both manual and automatic rules.
  const id=hash(JSON.stringify([order.id,'pdf',...key,v.id,v.revision,rule.destination]));
  const job:PrintJob={id,orderId:order.id,output,started,destination:route?.destination??{id:'',name:'بدون مقصد',width:v.width,enabled:false},fallback:route?.fallback??false,templateVersion:`pdf:${v.id}:${v.revision}`,pdf:{id:v.id,revision:v.revision,route:rule.destination,width:v.width,fields:pdfValues(output,order)},created:new Date().toISOString(),state:routed?'pending':'blocked',delivery:'windows-pdf',...(routed?{}:{message:`چاپگر یا عرض کاغذ مقصد با قالب مطابقت ندارد (${event}).`})};
  const inserted=await client.query('INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT(kind,id) DO NOTHING',[jobKind,id,JSON.stringify(job)]);
  return {routed,inserted:!!inserted.rowCount};
}
export async function queueNewKitchenPrints(client:Conn,order:Order,previous:Map<string,string|undefined>){
  if(!kioskOnBranch() || order.kioskDeviceId || !order.tickets.some(t=>t.state==='cooking'&&t.started&&previous.get(t.stall)!==t.started)) return;
  const plan=await loadPlan(client,order);
  if(!plan) return;
  const settings=await readPrintSettings(client);
  const {rules}=await pdfRules(client);
  for(const k of plan.kitchens){
    if(!k.allowed||order.tickets.find(t=>t.stall===k.key)?.started===previous.get(k.key))continue;
    const selection=matchPdfRule(rules,'kitchen-start',order,k.output);
    if(selection.rule)await insertPdfJob(client,order,k.output,settings,selection.rule,'kitchen-start');
    else if(!selection.managed)await insertJob(client,order,k.output,settings);
  }
}
export function printAllowed(job:PrintJob,source:Order|undefined,history=false){
  if(!source) return false;
  const gate=sitePrintPlan(source,{});
  if(job.output.kind==='call-center') return history || Boolean(gate&&summaryKey(gate.summary)===summaryKey(job.output));
  const group=job.output.group;
  const ticket=source.tickets.find(t=>t.stall===group.stall);
  if(!ticket?.started||ticket.started!==job.started||ticket.version!==group.version) return false;
  if(history) return ['cooking','ready'].includes(ticket.state) && !source.hold && source.dispatch!=='cancelled';
  return Boolean(gate?.kitchens.some(k=>k.key===group.stall&&k.allowed)) || (ticket.state==='ready'&&!source.hold&&source.dispatch!=='cancelled'&&Boolean(gate));
}
export async function printInbox(user:Actor,destination:string,status:string){
  insist(canUsePrintDesk(user),'دسترسی به صف چاپ مجاز نیست.');
  const result=await db.query(`SELECT jobs.data AS job,orders.data AS source FROM objects jobs LEFT JOIN orders ON orders.id=CASE WHEN (jobs.data->>'orderId') ~ '^[0-9a-f-]{36}$' THEN (jobs.data->>'orderId')::uuid END
    WHERE jobs.kind=$1 AND ($2='' OR jobs.data->>'state'=$2) AND ($3='' OR jobs.data->'destination'->>'id'=$3)
    ORDER BY jobs.data->>'created' DESC,jobs.id LIMIT 50`,[jobKind,status,destination]);
  return result.rows.map(({job,source})=>({job:job as PrintJob,allowed:printAllowed(job,source,Boolean(job.parent)||job.state==='submitted'||job.state==='confirmed')}));
}
export async function retryPrint(user:Actor,id:string){
  insist(canUsePrintDesk(user)&&/^[a-f0-9]{64}$/.test(id),'درخواست چاپ معتبر نیست.');
  return tx(async client=>{
    const result=await client.query(`SELECT j.data AS job,o.data AS source FROM objects j JOIN orders o ON o.id::text=j.data->>'orderId' WHERE j.kind=$1 AND j.id=$2 FOR UPDATE OF j`,[jobKind,id]);
    const job=result.rows[0]?.job as PrintJob|undefined;
    const source=result.rows[0]?.source as Order|undefined;
    insist(job&&!job.reprintId&&(['blocked','failed','uncertain','submitted','confirmed','cancelled'].includes(job.state)||(job.state==='pending'&&!job.delivery)),'این فیش برای چاپ دوباره آماده نیست.');
    const historical=job.state==='submitted'||job.state==='confirmed'||Boolean(job.parent);
    insist(printAllowed(job,source,historical),'شرایط سفارش اجازهٔ چاپ این فیش را نمی‌دهد.');
    const s=await readPrintSettings(client);
    const route=job.pdf?pdfDestination(s,{destination:job.pdf.route},job.output):resolvePrintRoute(s,job.output.kind==='kitchen'?job.output.group.stall:undefined);
    insist(route?.destination.printer,'نام چاپگر مقصد را در تنظیمات چاپ وارد کنید.');
    insist(!job.pdf||route.destination.width===job.pdf.width,'عرض کاغذ مقصد با قالب ذخیره‌شده هم‌خوان نیست.');
    const printer=route.destination.printer;
    const now=new Date().toISOString();
    // Replace failed attempts in place. A deliberate reprint of a submitted receipt is a new job.
    const next=historical&&['submitted','confirmed'].includes(job.state)?hash(randomUUID()):job.id;
    const originalWidth=job.pdf?.width??(job.destination.id?job.destination.width:route.destination.width);
    const legacyVersion=`${job.output.kind}:legacy-v3`;
    if(!job.templateVersion) await client.query('INSERT INTO objects VALUES($1,$2,$3) ON CONFLICT DO NOTHING',['site-print-template-version',legacyVersion,JSON.stringify({kind:job.output.kind,renderer:1,fields:defaultTemplates[job.output.kind]})]);
    await put(client,jobKind,next,{...job,id:next,destination:{...route.destination,printer,width:originalWidth},fallback:route.fallback,rows:job.pdf?undefined:job.rows??receiptRows(job.output),templateVersion:job.templateVersion??legacyVersion,delivery:job.pdf?'windows-pdf':'windows',state:'pending',claimedAt:null,message:null,created:now,...(next===job.id?{}:{parent:job.id,attempts:0})});
    if(next!==job.id) await put(client,jobKind,job.id,{...job,message:'چاپ مجدد در صف ثبت شد.',reprintId:next});
  });
}
