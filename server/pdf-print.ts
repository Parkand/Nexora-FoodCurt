import { randomUUID } from 'node:crypto';
import { db, put, tx, type Conn } from './db';
import { blank, cleanTemplate, events, keyOk, orderModes, type Rule, type Width } from '../domain/pdf-print';
import type { PrintSettings } from '../domain/print-routing';

const catalog='pdf-print-catalog', versions='pdf-print-version', routing='pdf-print-routing';
type Query=Pick<Conn,'query'>;
export type Entry={id:string; name:string; width:Width; revision:number};
export async function pdfRules(client:Query=db):Promise<{revision:number;rules:Rule[]}>{
  return (await client.query('SELECT data FROM objects WHERE kind=$1 AND id=$2',[routing,'main'])).rows[0]?.data??{revision:0,rules:[]};
}
export async function pdfCatalog():Promise<Entry[]>{return (await db.query('SELECT data FROM objects WHERE kind=$1 ORDER BY id',[catalog])).rows.map(r=>r.data);}
export async function pdfVersion(client:Query,id:string,revision:number){
  return (await client.query('SELECT data FROM objects WHERE kind=$1 AND id=$2',[versions,`${id}:${revision}`])).rows[0]?.data as (Entry & {template:ReturnType<typeof cleanTemplate>})|undefined;
}
export async function pdfVersions(id:string):Promise<Entry[]>{
  return (await db.query(`SELECT data-'template' AS data FROM objects WHERE kind=$1 AND id LIKE $2 ORDER BY (data->>'revision')::int DESC`,[versions,`${id}:%`])).rows.map(r=>r.data);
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
    if(!existing&&(await c.query('SELECT count(*)::int AS n FROM objects WHERE kind=$1',[catalog])).rows[0].n>=100)throw new Error('حداکثر تعداد قالب‌ها پر شده است.');
    const previous=(await c.query('SELECT data FROM objects WHERE kind=$1 AND id=$2',[catalog,id])).rows[0]?.data as Entry|undefined;
    if(existing&&(!previous||input.revision!==previous.revision||width!==previous.width))throw new Error('نسخه قالب تغییر کرده است. دوباره بارگیری کنید.');
    const entry={id,name,width,revision:(previous?.revision??0)+1};
    await c.query('INSERT INTO objects VALUES($1,$2,$3)',[versions,`${id}:${entry.revision}`,JSON.stringify({...entry,template})]);
    await put(c,catalog,id,entry);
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
    const next={revision:current.revision+1,rules:checked}; await put(c,routing,'main',next);return next;
  });
}
