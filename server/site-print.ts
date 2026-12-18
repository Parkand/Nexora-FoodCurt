import { randomUUID } from 'node:crypto';
import { defaultTemplates, receiptKinds, receiptRows, type ReceiptField, type ReceiptKind, type ReceiptTemplates } from '../domain/receipt-template';
import { db, hash, tx, type Conn } from './db';
import { kioskOnBranch } from './kiosk-device';
import { insist } from '../domain/rules';
import type { Actor, Order } from '../domain/types';
import { defaultPrintSettings, resolvePrintRoute, validatePrintSettings, type PrintSettings } from '../domain/print-routing';
import { sitePrintPlan, type SitePrintOutput } from '../domain/site-print-plan';
import type { PrintJob } from '../domain/print-job';
import { pdfRules, pdfVersion } from './pdf-print';
import { matchPdfRule, pdfDestination, pdfValues, type Event } from '../domain/pdf-print';

const summaryKey = (value: Extract<SitePrintOutput,{kind:'call-center'}>) => JSON.stringify([value.groups.map(({stall,version,items})=>[stall,version,items]),value.total,value.fee,value.paid,value.mode]);
type Query = Pick<Conn, 'query'>;
type SettingsRow = { revision: number; templates_saved: boolean };
type DestinationRow = { id: string; name: string; width: 58 | 80; enabled: boolean; printer: string | null };
type RouteRow = { primary_destination: string; fallback_destination: string };
type FieldRow = { kind: ReceiptKind; field: ReceiptField };
type StallRouteRow = RouteRow & { stall_id: string };
const routeFrom = (row: RouteRow | undefined) => ({ primary: row?.primary_destination ?? '', fallback: row?.fallback_destination ?? '' });
export const canUsePrintDesk = (user: Actor) => kioskOnBranch() && ['manager', 'operations'].includes(user.role);
export async function readPrintSettings(client: Query = db): Promise<PrintSettings> {
  const header = (await client.query<SettingsRow>('SELECT revision,templates_saved FROM site_print_settings WHERE id=$1', ['main'])).rows[0];
  if (!header) return defaultPrintSettings;
  const destinations = (await client.query<DestinationRow>('SELECT id,name,width,enabled,printer FROM site_print_destinations ORDER BY position')).rows;
  const fields = (await client.query<FieldRow>('SELECT kind,field FROM site_print_template_fields ORDER BY kind,position')).rows;
  const summary = (await client.query<RouteRow>("SELECT primary_destination,fallback_destination FROM site_print_routes WHERE kind='summary'")).rows[0];
  const kitchen = (await client.query<RouteRow>("SELECT primary_destination,fallback_destination FROM site_print_routes WHERE kind='kitchen'")).rows[0];
  const stalls = (await client.query<StallRouteRow>('SELECT stall_id,primary_destination,fallback_destination FROM site_print_stall_routes ORDER BY stall_id')).rows;
  const templates: ReceiptTemplates = { 'call-center': [], kitchen: [] };
  for (const row of fields) templates[row.kind].push(row.field);
  return {
    revision: header.revision,
    ...(header.templates_saved ? { templates } : {}),
    destinations: destinations.map(d => ({ id: d.id, name: d.name, width: d.width, enabled: d.enabled, ...(d.printer !== null ? { printer: d.printer } : {}) })),
    summary: routeFrom(summary),
    kitchen: routeFrom(kitchen),
    stalls: Object.fromEntries(stalls.map(row => [row.stall_id, routeFrom(row)])),
  };
}
async function saveTemplateVersion(client: Query, id: string, kind: ReceiptKind, revision: string | null, fields: readonly ReceiptField[]) {
  await client.query('INSERT INTO site_print_template_versions(id,kind,revision,renderer,fields) VALUES($1,$2,$3,1,$4) ON CONFLICT(id) DO NOTHING', [id, kind, revision, fields]);
}
export async function savePrintSettings(user: Actor, input: unknown) {
  insist(user.role === 'manager' && kioskOnBranch(), 'ویرایش تنظیمات چاپ فقط برای مدیر شعبه مجاز است.');
  const next = validatePrintSettings(input);
  return tx(async client => {
    await client.query('SELECT pg_advisory_xact_lock(8284105)');
    const current = await readPrintSettings(client);
    insist(next.revision === current.revision, 'تنظیمات تغییر کرده است؛ صفحه را تازه کنید.');
    next.revision++;
    for (const kind of receiptKinds) {
      const fields = next.templates?.[kind] ?? defaultTemplates[kind];
      await saveTemplateVersion(client, `${kind}:${next.revision}`, kind, String(next.revision), fields);
    }
    await client.query('INSERT INTO site_print_settings(id,revision,templates_saved) VALUES($1,$2,true) ON CONFLICT(id) DO UPDATE SET revision=EXCLUDED.revision,templates_saved=true', ['main', next.revision]);
    await client.query('DELETE FROM site_print_destinations');
    for (const [position, destination] of next.destinations.entries()) await client.query('INSERT INTO site_print_destinations(position,id,name,width,enabled,printer) VALUES($1,$2,$3,$4,$5,$6)', [position, destination.id, destination.name, destination.width, destination.enabled, destination.printer ?? null]);
    await client.query('DELETE FROM site_print_routes');
    await client.query("INSERT INTO site_print_routes(kind,primary_destination,fallback_destination) VALUES('summary',$1,$2),('kitchen',$3,$4)", [next.summary.primary, next.summary.fallback, next.kitchen.primary, next.kitchen.fallback]);
    await client.query('DELETE FROM site_print_stall_routes');
    for (const [stallId, route] of Object.entries(next.stalls)) await client.query('INSERT INTO site_print_stall_routes(stall_id,primary_destination,fallback_destination) VALUES($1,$2,$3)', [stallId, route.primary, route.fallback]);
    await client.query('DELETE FROM site_print_template_fields');
    for (const kind of receiptKinds) {
      const fields = next.templates?.[kind] ?? defaultTemplates[kind];
      for (const [position, field] of fields.entries()) await client.query('INSERT INTO site_print_template_fields(kind,position,field) VALUES($1,$2,$3)', [kind, position, field]);
    }
    return next;
  });
}
type PrintJobRecord = Omit<PrintJob, 'claimedAt' | 'message'> & { claimedAt?: string | null; message?: string | null };
function jobValues(job: PrintJobRecord): unknown[] {
  return [job.id, job.orderId, job.state, job.delivery ?? null, job.destination?.id ?? '', job.created, job.claimedAt ?? null, job.attempts ?? null, JSON.stringify(job)];
}
export async function insertPrintJob(client: Query, job: PrintJobRecord) {
  const result = await client.query('INSERT INTO site_print_jobs(id,order_id,state,delivery,destination_id,created_at,claimed_at,attempts,job) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) ON CONFLICT(id) DO NOTHING', jobValues(job));
  return !!result.rowCount;
}
export async function savePrintJob(client: Query, job: PrintJobRecord) {
  await client.query('INSERT INTO site_print_jobs(id,order_id,state,delivery,destination_id,created_at,claimed_at,attempts,job) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb) ON CONFLICT(id) DO UPDATE SET order_id=EXCLUDED.order_id,state=EXCLUDED.state,delivery=EXCLUDED.delivery,destination_id=EXCLUDED.destination_id,created_at=EXCLUDED.created_at,claimed_at=EXCLUDED.claimed_at,attempts=EXCLUDED.attempts,job=EXCLUDED.job', jobValues(job));
}

async function loadPlan(client: Query, order: Order) {
  const { rows } = await client.query("SELECT id, name FROM stalls WHERE id=ANY($1::text[])", [order.tickets.map(ticket => ticket.stall)]);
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
  await saveTemplateVersion(client,templateVersion,output.kind,String(settings.revision),fields);
  const routed=Boolean(route?.destination.printer);
  const job:PrintJob={id,orderId:order.id,destination:route?.destination??{id:'',name:'بدون مقصد',width:80,enabled:false},fallback:route?.fallback??false,output,started,templateVersion,rows:receiptRows(output,fields),created:new Date().toISOString(),state:routed?'pending':'blocked',delivery:'windows'};
  // Keep existing jobs and their snapshots immutable on duplicate requests.
  const inserted=await insertPrintJob(client,job);
  return {routed,inserted};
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
  const inserted=await insertPrintJob(client,job);
  return {routed,inserted};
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
  const result=await db.query<{job:PrintJob;source:Order|undefined}>(`SELECT j.job AS job,o.data AS source FROM site_print_jobs j LEFT JOIN orders o ON o.id=j.order_id
    WHERE ($1='' OR j.state=$1) AND ($2='' OR j.destination_id=$2)
    ORDER BY j.created_at DESC,j.id LIMIT 50`,[status,destination]);
  return result.rows.map(({job,source})=>({job,allowed:printAllowed(job,source,Boolean(job.parent)||job.state==='submitted'||job.state==='confirmed')}));
}
export async function retryPrint(user:Actor,id:string){
  insist(canUsePrintDesk(user)&&/^[a-f0-9]{64}$/.test(id),'درخواست چاپ معتبر نیست.');
  return tx(async client=>{
    const result=await client.query<{job:PrintJob;source:Order}>(`SELECT j.job AS job,o.data AS source FROM site_print_jobs j JOIN orders o ON o.id=j.order_id WHERE j.id=$1 FOR UPDATE OF j`,[id]);
    const job=result.rows[0]?.job;
    const source=result.rows[0]?.source;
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
    if(!job.templateVersion) await saveTemplateVersion(client,legacyVersion,job.output.kind,null,defaultTemplates[job.output.kind]);
    await savePrintJob(client,{...job,id:next,destination:{...route.destination,printer,width:originalWidth},fallback:route.fallback,rows:job.pdf?undefined:job.rows??receiptRows(job.output),templateVersion:job.templateVersion??legacyVersion,delivery:job.pdf?'windows-pdf':'windows',state:'pending',claimedAt:null,message:null,created:now,...(next===job.id?{}:{parent:job.id,attempts:0})});
    if(next!==job.id) await savePrintJob(client,{...job,message:'چاپ مجدد در صف ثبت شد.',reprintId:next});
  });
}
