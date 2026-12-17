import Title from '@/components/shared/PageTitle';
import { requireRole } from '@/server/workspace';
import { kioskOnBranch } from '@/server/kiosk-device';

export default async function Page(){
  await requireRole(['manager']);
  return <><Title tag="PDFME" title="طراح قالب و قوانین ارسال"/><p><a className="btn" href="/settings/printing">بازگشت به تنظیمات چاپ</a></p>{kioskOnBranch()?<iframe title="طراح رسمی pdfme و قوانین ارسال" src="/foodcurt-pdfme/index.html" style={{width:'100%',height:'85vh',minHeight:670,border:0}}/>:<p>این ابزار فقط در پنل شعبه فعال است.</p>}</>;
}
