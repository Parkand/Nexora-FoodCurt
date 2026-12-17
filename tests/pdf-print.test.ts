import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { blank, cleanTemplate, matchPdfRule, pdfValues, type Rule } from '../domain/pdf-print';
import type { SitePrintOutput } from '../domain/site-print-plan';
import type { Order } from '../domain/types';

const output = {kind:'kitchen',code:'FC-01',created:'2026-12-16T08:00:00Z',group:{stall:'east',name:'شرق',items:[{title:'برنج',qty:2}]}} as SitePrintOutput;
const order = {mode:'pickup',paid:true} as Order;
const rule:Rule = {template:'t',revision:1,event:'kitchen-start',destination:'@stall',stall:'east',payment:'paid',mode:'pickup',enabled:true};

test('designer starts empty and table bindings preserve the three order columns',()=>{
  assert.deepEqual(cleanTemplate(blank(58),58),blank(58));
  const table={name:'itemsTable',type:'table',position:{x:3,y:18},width:52,height:25,head:['غرفه','نام','تعداد'],__bodyRange:[0,1],__isSplit:true};
  const draft={...blank(58),schemas:[[table]]};
  const saved=cleanTemplate(draft,58).schemas[0][0];
  assert.equal(Object.hasOwn(saved,'__bodyRange'),false);
  assert.equal(Object.hasOwn(saved,'__isSplit'),false);
  assert.throws(()=>cleanTemplate({...draft,schemas:[[{...table,head:['نام','تعداد']}]]},58));
  assert.throws(()=>cleanTemplate({...draft,schemas:[[{...table,name:'__proto__'}]]},58));
  assert.throws(()=>cleanTemplate(draft,80));
});

test('only enabled rules of the current event can select a pinned version',()=>{
  assert.deepEqual(matchPdfRule([],rule.event,order,output),{managed:false,rule:undefined});
  assert.equal(matchPdfRule([{...rule,enabled:false}],rule.event,order,output).managed,false);
  assert.equal(matchPdfRule([rule],'manual-kitchen',order,output).managed,false);
  assert.deepEqual(matchPdfRule([rule],rule.event,{...order,paid:false},output),{managed:true,rule:undefined});
  assert.equal(matchPdfRule([{...rule,stall:'west'},rule,{...rule,revision:2}],rule.event,order,output).rule?.revision,1);
});

test('kitchen data includes only its items, without summary pricing fields',()=>{
  const values=pdfValues(output,order);
  assert.deepEqual(JSON.parse(values.itemsTable),[['شرق','برنج','۲']]);
  assert.equal(Object.hasOwn(values,'totalAmount'),false);
  assert.equal(Object.hasOwn(values,'deliveryFee'),false);
});
