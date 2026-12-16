import { actor } from '@/server/session';
import { canUsePrintDesk, queuePrint } from '@/server/site-print';

export async function POST(request: Request) {
  const user = await actor();
  if (!user || !canUsePrintDesk(user)) return Response.json({error:'دسترسی به ارسال فیش مجاز نیست.'},{status:403});
  try {
    const origin = request.headers.get('origin');
    const host = request.headers.get('host');
    if (!origin || new URL(origin).host !== host || !request.headers.get('content-type')?.startsWith('application/json')) return Response.json({error:'درخواست معتبر نیست.'},{status:403});
    const body = await request.text();
    if (body.length > 1024) return Response.json({error:'درخواست معتبر نیست.'},{status:400});
    const {id, rev, selection, routing} = JSON.parse(body);
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id) || !Number.isSafeInteger(rev) || rev < 0 || !Number.isSafeInteger(routing) || routing < 0 || typeof selection !== 'string' || selection.length > 110) return Response.json({error:'درخواست معتبر نیست.'},{status:400});
    return Response.json(await queuePrint(user,{id,rev,selection,routing}));
  } catch (error) {
    const text = error instanceof Error ? error.message : '';
    return Response.json({error:/[آ-ی]/.test(text)?text:'ثبت درخواست چاپ انجام نشد.'},{status:400});
  }
}
