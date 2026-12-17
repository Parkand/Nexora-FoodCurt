import Title from '@/components/shared/PageTitle';
import Editor from '@/components/operations/PrintSettingsEditor';
import { requireRole } from '@/server/workspace';
import { kioskOnBranch } from '@/server/kiosk-device';
import { db } from '@/server/db';
import { readPrintSettings, savePrintSettings } from '@/server/site-print';
import type { PrintSettings } from '@/domain/print-routing';

async function save(value: PrintSettings) {
  'use server';
  const user = await requireRole(['manager']);
  try { return {settings:await savePrintSettings(user,value)}; }
  catch (error) { const text=error instanceof Error?error.message:''; return {error:/[آ-ی]/.test(text)?text:'ذخیره تنظیمات چاپ انجام نشد.'}; }
}
export default async function Page() {
  await requireRole(['manager']);
  return <><Title tag="PRINT SETTINGS" title="تنظیمات چاپ" /><p><a className="btn" href="/settings">بازگشت به تنظیمات</a>{' '}<a className="btn" href="/operations/printing">مشاهده صف چاپ</a>{' '}<a className="btn" href="/settings/printing/designer">طراح pdfme و قوانین ارسال</a></p>{!kioskOnBranch()?<p>تنظیمات چاپ را در پنل شعبه باز کنید.</p>:<Settings />}</>;
}
async function Settings() {
  const [initial, result] = await Promise.all([readPrintSettings(),db.query<{id:string;name:string}>("SELECT id, data->>'name' AS name FROM objects WHERE kind='stall' AND coalesce(data->>'archivedAt','')='' ORDER BY data->>'name', id")]);
  return <Editor initial={initial} stalls={result.rows} save={save} />;
}
