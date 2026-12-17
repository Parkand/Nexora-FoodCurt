from pathlib import Path
import json
import re
from PIL import ImageFont
from functools import lru_cache

DIGITS=str.maketrans('۰۱۲۳۴۵۶۷۸۹٬','0123456789,')
NUMERIC=re.compile(r'[۰-۹]+(?:[٬/:][۰-۹]+)*')

@lru_cache
def measure_font(size):
    return ImageFont.truetype(str(Path(__file__).with_name('Vazirmatn-Regular.ttf')),size*10)

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / 'public/foodcurt-pdfme/approved-v9'

MODES = {'DineIn':'حضوری · مصرف در فودکورت', 'Takeaway':'بیرون‌بر · تحویل از کانتر', 'Pickup':'تحویل حضوری از فودکورت', 'Delivery':'ارسال'}
EVENTS = {'New':'جدید', 'Edited':'اصلاح سفارش', 'Return':'مرجوعی جزئی', 'ReturnFull':'مرجوعی کامل', 'Reprint':'چاپ مجدد', 'Cancel':'لغو', 'Unclaimed':'عدم مراجعه'}
GROUPS = [('Booth','غرفه · فیش مشتری',('DineIn','Takeaway','Delivery')),('CallCenter','کال‌سنتر · نسخه داخلی',('Pickup','Delivery')),('Kiosk','کیوسک · فیش مشتری',('Pickup','Delivery')),('Kitchen','آشپزخانه · به تفکیک غرفه',('DineIn','Takeaway','Delivery'))]


def variants():
    for group,title,modes in GROUPS:
        for mode in modes:
            for event in EVENTS:
                if event=='Unclaimed' and mode=='Delivery': continue
                yield f'{group}-{mode}-{event}', title, f'{MODES[mode]} — {EVENTS[event]}', group, mode, event
    for event,label in [('Collect','وصول هنگام تحویل'),('Paid','تسویه‌شده'),('Edited','جایگزین پس از تغییر مبلغ'),('Reprint','چاپ مجدد نسخه معتبر')]:
        yield f'Courier-Delivery-{event}', 'پیک · نسخه وصول',label,'Courier','Delivery',event


class Slip:
    def __init__(self): self.y=4; self.items=[]
    def add(self, typ, name, height, x=4, width=72, **props):
        self.items.append(dict(name='sample_'+name,type=typ,position=dict(x=x,y=self.y),width=width,height=height,**props))
    def text(self,name,value,height=6,size=10,align='right',color='#111111',x=4,width=72):
        # pdfme reverses mixed Persian/numeric runs. Render each value in its own LTR box.
        runs=[part.strip() for part in re.split('('+NUMERIC.pattern+')',value) if part.strip()]
        if len(runs)>1:
            font=measure_font(size)
            parts=[(part.translate(DIGITS),font.getlength(part.translate(DIGITS))/10*25.4/72+1.8) for part in runs]
            taken=sum(w for _,w in parts)
            right=x+width if align=='right' else x+(width+taken)/2
            for i,(part,w) in enumerate(parts):
                right-=w
                self.add('text',name if i==0 else f'{name}_{i}',height,right,w,content=part,fontName='Vazirmatn',fontSize=size,alignment='center',verticalAlignment='middle',lineHeight=1.08,characterSpacing=0,opacity=1,fontColor=color)
        else:
            if NUMERIC.fullmatch(value): value=value.translate(DIGITS)
            self.add('text',name,height,x,width,content=value,fontName='Vazirmatn',fontSize=size,alignment=align,verticalAlignment='middle',lineHeight=1.08,characterSpacing=0,opacity=1,fontColor=color)
        self.y+=height
    def band(self,name,value,dark=False):
        self.add('rectangle',name+'_bg',8,readOnly=True,color='#111111' if dark else '#eeeeee',borderColor='#111111',borderWidth=0,radius=0,rotate=0,opacity=1)
        self.text(name,value,8,12,'center','#ffffff' if dark else '#111111')
    def table(self,name,headers,widths,rows):
        cell=dict(fontName='Vazirmatn',alignment='center',verticalAlignment='middle',fontSize=8,lineHeight=1.1,characterSpacing=0,fontColor='#111111',backgroundColor='',borderColor='#888888',borderWidth=dict.fromkeys(('top','bottom','left','right'),.15),padding=dict(top=1.1,bottom=1.1,left=.55,right=.55))
        rows=[[value.translate(DIGITS) if NUMERIC.fullmatch(value) else value for value in row] for row in rows]
        height=6*(len(rows)+1)
        self.add('table',name,height,content=json.dumps(rows,ensure_ascii=False,separators=(',',':')),showHead=True,repeatHead=True,head=headers,headWidthPercentages=widths,tableStyles=dict(borderColor='#333333',borderWidth=.18),headStyles=dict(cell,backgroundColor='#ececec'),bodyStyles=dict(cell,alternateBackgroundColor='#f8f8f8'),columnStyles={})
        self.y+=height+3
    def done(self): return dict(basePdf=dict(width=80,height=max(60,self.y+7),padding=[3,3,3,3]),schemas=[self.items])


def make(group,mode,event):
    p=Slip(); delivery=mode=='Delivery'; kitchen=group=='Kitchen'; call=group=='CallCenter'; customer=group in ('Booth','Kiosk'); single=group in ('Booth','Kitchen')
    if group=='Courier':
        p.text('receipt','شماره فیش: ۱۰۴۲',11,16,'center')
        p.text('issued_at','تاریخ: ۱۴۰۵/۰۹/۲۵   |   ساعت: '+('۱۴:۲۴' if event=='Edited' else '۱۴:۱۸'),9,10,'center')
        p.band('collect_label','مبلغ قابل دریافت به تومان',True)
        p.text('collect',{'Paid':'۰','Edited':'۳۶۵٬۰۰۰'}.get(event,'۳۳۰٬۰۰۰'),14,22,'center')
        return p.done()
    p.text('title','فیش آشپزخانه' if kitchen else 'فیش داخلی کال‌سنتر' if call else 'فیش مشتری · '+('کیوسک' if group=='Kiosk' else 'غرفه'),10,17,'center')
    full_return=event=='ReturnFull'
    p.band('event',EVENTS[event],True)
    if full_return: event='Return'
    p.text('mode',MODES[mode],7,11,'center')
    p.text('receipt','شماره فیش: ۱۰۴۲',9,17,'center')
    p.text('ordered_at','ثبت سفارش: ۱۴۰۵/۰۹/۲۵ · ساعت ۱۴:۰۲',6,9)
    p.text('stall','غرفه: نکسورا' if single else 'غرفه‌ها: نکسورا و نوشین',6)
    if mode=='DineIn': p.text('table_seat','میز: ۱۲',6)
    if mode in ('Pickup','Takeaway') and not kitchen:
        p.text('pickup_counter','محل دریافت: '+('کانتر نکسورا' if single else 'کانتر مرکزی فودکورت'),6)
    if group=='Kiosk': p.text('tracking','کد پیگیری: ۸۶۴۲',6)
    if delivery and not kitchen or call:
        p.text('subscriber','نام مشترک: مشتری نمونه',6)
        p.text('phone','شماره همراه: ۰۹۱۲۰۰۰۰۰۰۰',6)
        if delivery:
            p.text('address','آدرس: شهر نمونه، خیابان بهار، کوچه سرو',6)
            p.text('address_extra','پلاک ۱۲، واحد ۳ · تحویل در ورودی ساختمان',6)
        elif call: p.text('promise','زمان وعده تحویل: ۱۴:۳۵',6)
    p.y+=2
    cols=['جمع','فی','تعداد','نام قلم'] if customer else ['تعداد','نام قلم']
    widths=[23,23,12,42] if customer else [19,81]
    if not single: cols=['غرفه']+cols; widths=([16,20,19,10,35] if customer else [22,16,62])
    normal=[['نکسورا','چلو جوجه','۲','۱۴۰٬۰۰۰','۲۸۰٬۰۰۰'],['نکسورا','سالاد فصل','۱','۲۵٬۰۰۰','۲۵٬۰۰۰']]
    if not single: normal.append(['نوشین','دوغ','۱','۲۰٬۰۰۰','۲۰٬۰۰۰'])
    edited=[['نکسورا','چلو جوجه','۱','۱۴۰٬۰۰۰','۱۴۰٬۰۰۰'],['نکسورا','چلو کوبیده','۲','۱۰۰٬۰۰۰','۲۰۰٬۰۰۰']]+normal[2:]
    def display(row):
        stall,item,qty,unit,total=row
        return ([] if single else [stall])+([total,unit,qty,item] if customer else [qty,item])
    def money_field(name,value): p.text(name,value,6)
    def amount(x): return f'{x:,}'.replace(',','٬').translate(str.maketrans('0123456789','۰۱۲۳۴۵۶۷۸۹'))
    subtotal=(305000 if single else 325000) if event!='Edited' else (340000 if single else 360000)
    fee=25000 if delivery else 0; discount=0 if single else 10000; total=subtotal+fee-discount
    if event=='Edited':
        p.text('revision','نسخه ۲ · اصلاح در ساعت ۱۴:۱۲',6,11)
        if kitchen: p.text('no_recook','اقلام بدون تغییر را دوباره آماده نکنید.',6,10)
        if call and delivery: p.text('address_change','تغییر آدرس: واحد ۲ ← واحد ۳',6,10)
        p.band('changes_title','تغییرات ثبت‌شده')
        change_cols=['بعد','قبل','قلم','تغییر']; change_widths=[12,12,45,31]
        changes=[['۲','۰','چلو کوبیده','اضافه شد'],['۰','۱','سالاد فصل','حذف شد'],['۱','۲','چلو جوجه','تغییر تعداد']]
        p.table('changes',change_cols,change_widths,changes)
    elif event=='Reprint':
        p.text('revision','بازصدور نسخه ۱ · بدون تغییر در سفارش',6,10)
        if kitchen: p.text('no_recook','این نسخه دستور پخت دوباره نیست.',6,10)
    elif event in ('Return','Cancel','Unclaimed'):
        p.text('original','ارجاع به فیش اصلی ۱۰۴۲ · نسخه ۱',6,11)
        p.text('event_time','زمان ثبت رویداد: ۱۴۰۵/۰۹/۲۵ · ۱۴:۳۶',6,9)
        reason='آسیب بسته‌بندی' if event=='Return' else 'درخواست مشتری' if event=='Cancel' else 'عدم مراجعه پس از آماده‌سازی'
        p.text('reason','دلیل: '+reason,6,10)
        if kitchen: p.text('stop','اعلان داخلی؛ دستور پخت نیست.',6,11)
        if event=='Return': p.text('return_kind','همهٔ اقلام سفارش برگشت داده شدند' if full_return else 'فقط اقلام مرجوعی ثبت‌شده',6,10)
        if call: p.text('package_state','وضعیت بسته: '+('برگشت به فودکورت' if event=='Return' else 'تحویل نشده'),6)
    if event not in ('Cancel','Unclaimed'):
        p.band('items_title','اقلام مرجوعی' if event=='Return' else 'فهرست نهایی اقلام' if event=='Edited' else 'اقلام سفارش')
        returned=[['نکسورا','چلو جوجه','۱','۱۴۰٬۰۰۰','۱۴۰٬۰۰۰']]
        p.table('items',cols,widths,[display(row) for row in ((normal if full_return else returned) if event=='Return' else edited if event=='Edited' else normal)])
    if kitchen and event in ('New','Edited','Reprint'):
        p.text('prep_note','پخت: بدون افزودنی · بسته‌بندی: '+('جداگانه' if mode!='DineIn' else 'سرو در سالن'),6,10)
    if not kitchen:
        if event in ('Return','Cancel','Unclaimed'):
            money_field('refund','مبلغ بازپرداخت: '+amount(140000 if event=='Return' and not full_return else total)+' تومان')
            money_field('refund_state','وضعیت بازپرداخت: '+('انجام شد · مرجع ۸۰۲۱' if event=='Return' else 'در انتظار'))
        else:
            if delivery: money_field('fee','هزینه ارسال: '+amount(fee)+' تومان')
            if discount: money_field('discount','تخفیف: '+amount(discount)+' تومان')
            p.band('total','جمع نهایی: '+amount(total)+' تومان',True)
            paid=0 if delivery else (total-35000 if event=='Edited' else total)
            money_field('tender','روش و وضعیت: '+('پرداخت در محل · تسویه نشده' if delivery else 'کارت · '+('تسویه ناقص' if paid<total else 'تسویه شده')))
            money_field('paid','پرداخت‌شده: '+amount(paid)+' تومان')
            money_field('balance','مانده: '+amount(total-paid)+' تومان')
            if event=='Edited': money_field('delta','افزایش نسبت به نسخه قبل: ۳۵٬۰۰۰ تومان')
    return p.done()


if __name__=='__main__':
    ASSETS.mkdir(parents=True,exist_ok=True)
    for key,_,_,group,mode,event in variants():
        (ASSETS/(key+'.json')).write_text(json.dumps(make(group,mode,event),ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
