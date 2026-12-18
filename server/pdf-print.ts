import { randomUUID } from 'node:crypto';
import { db, tx, type Conn } from './db';
import { blank, cleanTemplate, events, keyOk, orderModes, type Rule, type Width } from '../domain/pdf-print';
import type { PrintSettings } from '../domain/print-routing';

type Query=Pick<Conn,'query'>;
export type Entry={id:string; name:string; width:Width; revision:number};
type RuleRow={template:string; revision:number; event:Rule['event']; destination:string; stall:string; payment:Rule['payment']; mode:Rule['mode']; enabled:boolean};
export async function pdfRules(client:Query=db):Promise<{revision:number;rules:Rule[]}>{
  const routing=(await client.query<{revision:number}>('SELECT revision FROM pdf_print_routing WHERE id=$1',['main'])).rows[0];
  if(!routing) return {revision:0,rules:[]};
  const rules=(await client.query<RuleRow>('SELECT template_id AS template,template_revision AS revision,event,destination,stall,payment,mode,enabled FROM pdf_print_rules ORDER BY position')).rows;
  return {revision:routing.revision,rules};
}
export async function pdfCatalog():Promise<Entry[]>{
  return (await db.query<Entry>('SELECT id,name,width,revision FROM pdf_print_catalog ORDER BY id')).rows;
}
export async function pdfVersion(client:Query,id:string,revision:number){
  return (await client.query<Entry & {template:ReturnType<typeof cleanTemplate>}>('SELECT template_id AS id,name,width,revision,template FROM pdf_print_versions WHERE template_id=$1 AND revision=$2',[id,revision])).rows[0];
}
export async function pdfVersions(id:string):Promise<Entry[]>{
  return (await db.query<Entry>('SELECT template_id AS id,name,width,revision FROM pdf_print_versions WHERE template_id=$1 ORDER BY revision DESC',[id])).rows;
}
const bad=():never=>{throw new Error('نام، نسخه، شرط یا مقصد انتخاب‌شده معتبر نیست.');};
export async function savePdf(input:{id?:unknown; revision?:unknown; name?:unknown; width?:unknown; height?:unknown; template?:unknown}){
  if(typeof input.name!=='string'||!input.name.trim()||input.name.trim().length>80||(input.width!==58&&input.width!==80))return bad();
  const name=input.name.trim(),width=input.width;
  const existing=keyOk(input.id)?input.id:null;
  if(input.id!==undefined&&!existing)return bad();
  const template=cleanTemplate(input.template??(!existing&&typeof input.height==='number'?blank(width,input.height):null),width);
  return tx(async c=>{
    await c.query('SELECT pg_advisory_xact_lock(8284107)');
    const id=existing??randomUUID();
    if(!existing&&(await c.query('SELECT count(*)::int AS n FROM pdf_print_catalog')).rows[0].n>=100)throw new Error('حداکثر تعداد قالب‌ها پر شده است.');
    const previous=(await c.query<Entry>('SELECT id,name,width,revision FROM pdf_print_catalog WHERE id=$1',[id])).rows[0];
    if(existing&&(!previous||input.revision!==previous.revision||width!==previous.width))throw new Error('نسخه قالب تغییر کرده است. دوباره بارگیری کنید.');
    const entry={id,name,width,revision:(previous?.revision??0)+1};
    await c.query('INSERT INTO pdf_print_catalog(id,name,width,revision) VALUES($1,$2,$3,$4) ON CONFLICT(id) DO UPDATE SET name=EXCLUDED.name,width=EXCLUDED.width,revision=EXCLUDED.revision',[entry.id,entry.name,entry.width,entry.revision]);
    await c.query('INSERT INTO pdf_print_versions(template_id,revision,name,width,template) VALUES($1,$2,$3,$4,$5)',[id,entry.revision,entry.name,entry.width,JSON.stringify(template)]);
    return {...entry,template};
  });
}
export async function savePdfRules(input:{revision:unknown;rules:unknown},settings:PrintSettings){
  if(!Array.isArray(input.rules)||input.rules.length>40)return bad();
  const rules:Rule[]=input.rules;
  return tx(async c=>{
    await c.query('SELECT pg_advisory_xact_lock(8284107)');
    const current=await pdfRules(c);
    if(input.revision!==current.revision)throw new Error('قوانین تغییر کرده‌اند. دوباره بارگیری کنید.');
    const checked:Rule[]=[];
    for(const r of rules){
      if(!r||!events.includes(r.event)||!keyOk(r.template)||!Number.isSafeInteger(r.revision)||r.revision<1||typeof r.enabled!=='boolean'||(r.stall!==''&&!keyOk(r.stall))||!['any','paid','unpaid'].includes(r.payment)||(r.mode!==''&&!orderModes.includes(r.mode))||(r.destination!==''&&r.destination!=='@stall'&&!keyOk(r.destination)))return bad();
      if(r.event==='manual-summary'&&(r.stall||r.destination==='@stall'))return bad();
      const v=await pdfVersion(c,r.template,r.revision);
      if(!v)return bad();
      if(r.enabled&&(!v.template.schemas.some(page=>page.length)||!(r.destination==='@stall'||settings.destinations.some(d=>d.id===r.destination&&d.enabled&&!!d.printer&&d.width===v.width))))return bad();
      checked.push({template:r.template,revision:r.revision,event:r.event,destination:r.destination,stall:r.stall,payment:r.payment,mode:r.mode,enabled:r.enabled});
    }
    const next={revision:current.revision+1,rules:checked};
    await c.query('INSERT INTO pdf_print_routing(id,revision) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET revision=EXCLUDED.revision',['main',next.revision]);
    await c.query('DELETE FROM pdf_print_rules');
    for(const [position,r] of checked.entries()) await c.query('INSERT INTO pdf_print_rules(position,template_id,template_revision,event,destination,stall,payment,mode,enabled) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[position,r.template,r.revision,r.event,r.destination,r.stall,r.payment,r.mode,r.enabled]);
    return next;
  });
}
