import type { PosReceipt } from './stall-pos';
import type { Line, Order, Ticket } from './types';

type Schema = { name: string; type: string; [key: string]: unknown };
export type Sample = { schemas: Schema[][] };
type Section = { label: string; headers: string[]; widths: number[]; rows: string[][] };
const money = (value: number) => new Intl.NumberFormat('en-US').format(value);
const date = (value: string) => new Intl.DateTimeFormat('fa-IR-u-nu-latn', { timeZone: 'Asia/Tehran', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
const safe = (text: string) => text.replace(/[\x00-\x1f\x7f]/g, ' ');

export function boothPreview(stall: string, sale: PosReceipt) {
  const paid = sale.cash + sale.card;
  return {
    title: 'فیش مشتری غرفه', code: sale.code, stall, date: date(sale.created),
    status: sale.mode === 'phone' ? 'تلفنی · ارسال' : 'ثبت در پیشخوان · نوع مصرف ثبت نشده',
    totals: [['جمع اقلام', money(sale.subtotal)], ['تخفیف', money(sale.deduction)], ['هزینه ارسال', money(sale.fee)], ['جمع نهایی', money(sale.total)], ['پرداخت‌شده', money(paid)], ['مانده', money(sale.total - paid)]],
    sections: [{ label: 'اقلام ثبت‌شده', headers: ['جمع', 'فی', 'تعداد', 'نام قلم'], widths: [23, 23, 12, 42], rows: sale.lines.map(l => [money(l.price * l.qty), money(l.price), money(l.qty), safe(l.title)]) }],
  };
}

export function kitchenChanges(before: readonly Line[], after: readonly Line[]) {
  const old = new Map(before.map(l => [l.id, l]));
  const next = new Map(after.map(l => [l.id, l]));
  return [...new Set([...next.keys(), ...old.keys()])].flatMap(id => {
    const a = old.get(id), b = next.get(id);
    if (a && b && a.qty === b.qty && a.title === b.title && a.price === b.price) return [];
    const label = !a ? 'اضافه شد' : !b ? 'حذف شد' : a.qty !== b.qty ? 'تعداد تغییر کرد' : a.title !== b.title ? 'نام تغییر کرد' : 'قیمت تغییر کرد';
    return [[money(b?.qty ?? 0), money(a?.qty ?? 0), safe(a && b && a.title !== b.title ? `${a.title} / ${b.title}` : (b ?? a)!.title), label]];
  });
}
export function kitchenPreview(stall: string, order: Order, ticket: Ticket, previous?: Ticket) {
  const sections: Section[] = [];
  if (previous) {
    const rows = kitchenChanges(previous.lines, ticket.lines);
    sections.push({ label: 'تغییرات ثبت‌شده نسبت به نسخه قبل', headers: ['بعد', 'قبل', 'قلم', 'تغییر'], widths: [12, 12, 45, 31], rows: rows.length ? rows : [['', '', '', 'بدون تغییر اقلام']] });
  }
  sections.push({ label: 'اقلام فعلی همین غرفه', headers: ['تعداد', 'نام قلم'], widths: [19, 81], rows: ticket.lines.map(l => [money(l.qty), safe(l.title)]) });
  return { title: 'فیش آشپزخانه', code: order.code, stall, date: date(order.created),
    status: order.mode === 'delivery' ? 'ارسال' : 'تحویل حضوری · نوع مصرف ثبت نشده',
    totals: [[previous ? 'نسخه اصلاح‌شده غرفه' : 'نسخه فعلی غرفه', money(ticket.version)]], sections };
}

export function previewTemplate(sample: Sample, model: ReturnType<typeof boothPreview> | ReturnType<typeof kitchenPreview>) {
  // Borrow only the v9 table style, not any sample content, sizing, or field bindings.
  const table = sample.schemas[0].find(s => s.name === 'sample_items' && s.type === 'table');
  if (!table) throw Error('Missing v9 items style');
  const style = { tableStyles: table.tableStyles, headStyles: table.headStyles, bodyStyles: table.bodyStyles, columnStyles: table.columnStyles };
  let serial = 0;
  const text = (content: string, y: number, size = 10, x = 4, width = 72, alignment = 'center'): Schema => ({ name: `t_${serial++}`, type: 'text', position: { x, y }, width, height: 7, content, fontName: 'Vazirmatn', fontSize: size, alignment, verticalAlignment: 'middle', fontColor: '#111111' });
  return { basePdf: { width: 80, height: 175, padding: [3,3,3,3] }, schemas: model.sections.map(section => {
    const page = [text('پیش‌نمایش · دستور چاپ یا پخت نیست', 4, 9), text(model.title, 12, 15), text(model.code, 20, 12), text(model.date, 27, 9), text(safe(model.stall), 34, 11), text(model.status, 42, 9)];
    model.totals.forEach(([label, value], i) => { const y = 50 + i * 7; page.push(text(label, y, 10, 38, 38, 'right'), text(value, y, 10, 4, 31, 'left')); });
    const y = 52 + model.totals.length * 7;
    page.push(text(model.totals.length > 1 ? `${section.label} · تومان` : section.label, y, 10));
    page.push({ ...style, name: `table_${serial++}`, type: 'table', position: { x: 4, y: y + 8 }, width: 72, height: 11, showHead: true, repeatHead: true, head: section.headers, headWidthPercentages: section.widths, content: JSON.stringify(section.rows) });
    return page;
  }) };
}
