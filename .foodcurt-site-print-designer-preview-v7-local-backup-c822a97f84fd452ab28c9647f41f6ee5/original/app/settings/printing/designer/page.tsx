import { requireRole } from '@/server/workspace';
import { kioskOnBranch } from '@/server/kiosk-device';

export default async function Page(){
  await requireRole(['manager']);
  if(!kioskOnBranch())return <p>این ابزار فقط در پنل شعبه فعال است. <a href="/settings/printing">بازگشت به تنظیمات چاپ</a></p>;
  return <iframe title="طراح قالب رسید و قوانین چاپ" src="/foodcurt-pdfme/index.html?v=6" style={{display:'block',width:'100%',height:'max(610px, 88dvh)',border:0}}/>;
}

