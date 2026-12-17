import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { boothPreview, kitchenPreview, previewTemplate } from '../domain/live-receipt-preview';
import type { PosReceipt } from '../domain/stall-pos';
import type { Line, Order, Ticket } from '../domain/types';

const load = createRequire(resolve('package.json'));
const { render } = load('./tools/foodcurt-pdfme/render.cjs');
const sample = (kind: string) => JSON.parse(readFileSync(`public/foodcurt-pdfme/approved-v9/${kind}-Delivery-New.json`, 'utf8'));
const created = '2026-12-16T12:34:00Z';
const receipt: PosReceipt = { code: 'P-1234567890ABCDEF', created, operator: 'private', mode: 'phone', phone: 'PRIVATE_PHONE', address: 'PRIVATE_ADDRESS', zone: 'private', deliveryNote: 'private', fee: 7000, number: 1, businessDay: '2026-12-16', cash: 9000, card: 1000, subtotal: 20000, deduction: 2000, total: 25000, lines: [{ id: 'x', title: 'Fresh Soup', qty: 2, price: 10000, note: 'private' }] };
const booth = boothPreview('Test Booth', receipt);
assert.deepEqual(booth.totals.map(r => r[1]), ['20,000','2,000','7,000','25,000','10,000','15,000']);
assert.match(boothPreview('Test Booth', {...receipt, mode: 'counter'}).status, /ثبت نشده/);
const mk = (id: string, qty: number, stall = 'a'): Line => ({ id, title: id, qty, stall, price: 5000 });
const old: Ticket = { stall: 'a', version: 1, lines: [mk('SKEWER', 4), mk('REMOVED', 1), mk('SAME', 1)], state: 'accepted' };
const ticket: Ticket = { ...old, version: 2, lines: [mk('SKEWER', 2), mk('ADDED', 3), mk('SAME', 1)] };
const order = { code: '123456ABCDEF', created, mode: 'pickup', tickets: [ticket, { ...ticket, stall: 'secret', lines: [mk('OTHER_STALL', 1, 'secret')] }] } as Order;
const kitchen = kitchenPreview('Test Booth', order, ticket, old);
assert.deepEqual(kitchen.sections[0].rows.map(r => r.slice(0,3)), [['2','4','SKEWER'], ['3','0','ADDED'], ['0','1','REMOVED']]);
assert.match(kitchen.status, /نوع مصرف ثبت نشده/);
const fixtures = [['booth', 'Booth', booth], ['kitchen-edit', 'Kitchen', kitchen], ['long', 'Booth', boothPreview('Test Booth', {...receipt, lines: Array.from({ length: 45 }, (_, i) => ({ ...receipt.lines[0], title: `ROW-${String(i).padStart(3, '0')}` })) })]] as const;
async function run() {
  for (const [name, kind, model] of fixtures) {
    const template = previewTemplate(sample(kind), model);
    assert.doesNotMatch(JSON.stringify(template), /PRIVATE|OTHER_STALL|مشتری نمونه|چلو جوجه/);
    const pdf = Buffer.from(await render(template, {}));
    assert.equal(pdf.subarray(0, 4).toString(), '%PDF');
    if (process.env.PDF_TEST_OUTPUT) writeFileSync(resolve(process.env.PDF_TEST_OUTPUT, `${name}.pdf`), pdf);
  }
  console.log('Receipt field mapping, scope, v9 styles and pdfme render: passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
