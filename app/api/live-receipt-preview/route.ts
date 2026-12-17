import { actor } from '@/server/session';
import { canPreviewOrders, loadPreview } from '@/server/live-receipt-preview';
import { boothPreview, kitchenPreview, previewTemplate, type Sample } from '@/domain/live-receipt-preview';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

export const runtime = 'nodejs';
const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };
const fail = (message: string, status: number) => new Response(message, { status, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } });
export async function POST(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== req.headers.get('host')) return fail('منشأ درخواست معتبر نیست.', 403);
  if (req.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return fail('فرمت درخواست نامعتبر است.', 415);
  try {
    const user = await actor();
    if (!canPreviewOrders(user)) return fail('دسترسی به پیش‌نمایش مجاز نیست.', 403);
    const reader = req.body?.getReader();
    if (!reader) return fail('درخواست خالی است.', 400);
    let size = 0;
    const chunks: Uint8Array[] = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) { await reader.cancel(); return fail('درخواست بیش از حد بزرگ است.', 413); }
      chunks.push(value);
    }
    const form = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
    const kind = form.get('kind'), stall = form.get('stall'), code = form.get('code')?.trim().toUpperCase();
    if ((kind !== 'booth' && kind !== 'kitchen' && kind !== 'kitchen-edit') || !stall || stall.length > 160 || !code || !(kind === 'booth' ? /^P-[0-9A-F]{16}$/ : /^[0-9A-F]{12}$/).test(code)) return fail('نوع پیش‌نمایش، غرفه یا کد فیش معتبر نیست.', 400);
    const row = await loadPreview(user, stall, code, kind);
    if (!row) return fail('فیش در محدودهٔ دسترسی شما پیدا نشد.', 404);
    if (row.kind === 'missing-history') return fail('نسخه‌های ثبت‌شده برای مقایسهٔ این اصلاح کافی نیستند. می‌توانید نسخهٔ فعلی را جداگانه ببینید.', 409);
    const asset = row.kind === 'booth' ? 'Booth-Delivery-New.json' : 'Kitchen-Delivery-New.json';
    const sample = JSON.parse(await readFile(join(process.cwd(), 'public', 'foodcurt-pdfme', 'approved-v9', asset), 'utf8')) as Sample;
    const data = row.kind === 'booth' ? boothPreview(row.name, row.receipt) : kitchenPreview(row.name, row.order, row.ticket, row.previous);
    const load = createRequire(join(process.cwd(), 'package.json'));
    const { render } = load(join(process.cwd(), 'tools', 'foodcurt-pdfme', 'render.cjs')) as { render: (t: unknown, f: Record<string,string>) => Promise<Uint8Array> };
    const pdf = Uint8Array.from(await render(previewTemplate(sample, data), {}));
    if (!pdf.length || pdf.length > 8 * 1024 * 1024) return fail('اندازهٔ فایل پیش‌نمایش معتبر نیست.', 422);
    return new Response(pdf, { headers: { ...headers, 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline; filename="foodcurt-preview.pdf"' } });
  } catch (error) {
    console.error('FoodCurt live receipt preview failed:', error instanceof Error ? error.name : 'error');
    return fail('ساخت پیش‌نمایش ممکن نشد.', 500);
  }
}
