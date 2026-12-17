const roles={manager:"مدیر",operations:"عملیات",finance:"مالی",stall:"غرفه",courier:"پیک",service:"خدمات",hygiene:"بهداشت",tower:"برج",customer:"مشتری",cashier:"صندوق‌دار",guest:"عمومی",device:"دستگاه"};
const groupRoles=page=>Object.keys(roles).filter(role=>page.guide.roles.includes(role)||page.guide.roles.includes("all")&&!(["guest","device","cashier"].includes(role))||page.guide.roles.includes("staff")&&!["customer","guest","device","cashier"].includes(role));
const grid=(columns,rows)=>'<div class="scroll"><table><thead><tr>'+columns.map(col=>'<th>'+esc(col)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const fold=(label,body)=>'<details><summary>'+esc(label)+'</summary>'+body+'</details>';
const block=value=>'<pre dir="ltr">'+esc(value)+'</pre>';
const relatedPages=routes=>data.pages.filter(page=>routes.includes(page.route)).map(page=>link('pages',page)).join('');
const arrows=steps=>'<div class="flow">'+steps.map(step=>'<span>'+esc(step)+'</span>').join(' ← ')+'</div>';
function operationsTable(actions){
 return grid(['مسیر','فرمان یا روش','دسترسی','ورودی شاخص','نتیجه مورد انتظار','آزمون مرزی','مرجع','شواهد SQL تابع؛ شامل شاخه‌های شرطی'],actions.map(action=>[action.route,action.name,action.access,action.input,action.result,action.test,action.source,action.effects?.join(' ؛ ')||'بررسی در سرویس']));
}
function diagram(){
 const connected=new Set(data.relations.flatMap(([from,,to])=>[from,to]));
 const rows=data.relations.map(([from,col,to,target,kind],index)=>{
  const many=col.includes('[]');
  const optional=data.tables.find(table=>table.name===from).fields.find(field=>field[0]===col.split(',')[0])?.[3]==='اختیاری';
  const left=from==='stall_pos_cashiers'?'0..1':'0..*';
  const right=kind?(many?'0..*':'0..1'):optional?'0..1':'1';
  const box=(x,name,field)=>'<a href="#tables:'+encodeURIComponent(name)+'"><rect x="'+x+'" y="3" width="300" height="63" rx="10" fill="currentColor" fill-opacity=".06" stroke="currentColor"/><text x="'+(x+150)+'" y="28" font-weight="bold">'+esc(name)+'</text><text x="'+(x+150)+'" y="50" font-size="12">'+esc(field)+'</text></a>';
  return '<g transform="translate(0 '+index*78+')">'+box(4,from,col)+box(494,to,target)+'<path d="M304 35 H494" stroke="currentColor" '+(kind?'stroke-dasharray="6 4"':'')+'/><text x="332" y="26">'+left+'</text><text x="464" y="26">'+right+'</text><text x="399" y="55">'+(kind?'منطقی':'FK')+'</text></g>';
 });
 return '<p>سمت چپ رکورد ارجاع‌دهنده است. خط پیوسته کلید خارجی و خط‌چین رابطه منطقی است. * یعنی چندین رکورد. تعدادهای منطقی بیانگر الگوی داده‌اند و تضمین پایگاه داده نیستند.</p><div class="scroll"><svg dir="ltr" direction="ltr" width="800" height="'+rows.length*78+'" text-anchor="middle" fill="currentColor" font-size="14" aria-label="نمودار ارتباط جداول">'+rows.join('')+'</svg></div><h2>جداول بدون رابطه ثبت‌شده</h2>'+data.tables.filter(table=>!connected.has(table.name)).map(table=>link('tables',table)).join('');
}
function maps(item){
 const actions=data.api.flatMap(api=>api.actions??[]);
 if(item.name==='access')return fold('مجوز و محدوده عملیات',operationsTable(actions))+'<p>مجوز ورود به صفحه بر اساس کد؛ مجوز عملیات ممکن است محدودتر باشد. مسیرهای انتقالی در مقصد کنترل می‌شوند. نمای فروشگاه برای کارکنان با storefront=1 ممکن است.</p>'+grid(['صفحه',...Object.values(roles)],data.pages.map(page=>[page.route,...Object.keys(roles).map(role=>page.guide.roles.includes('redirect')?'↪':groupRoles(page).includes(role)?'✓':'—')]));
 if(item.name==='tests')return fold('آزمون‌های عملیاتی؛ اجرای دستی لازم است',operationsTable(actions))+'<p>سناریوهای پیشنهادی برای محیط آزمایشی؛ ثبت تصویر به معنی اجرای آزمون نیست.</p>'+grid(['مسیر','پیش‌شرط نقش','اقدام و نتیجه مورد انتظار'],data.pages.map(page=>[page.route,groupRoles(page).map(role=>roles[role]).join('، '),page.guide.test]));
 if(item.name==='erd')return diagram();
 return [['انقضای تأیید','گذشت مهلت','رد تأیید','بازخوانی وضعیت'],['اختلاف نسخه','تغییر هم‌زمان','رد نسخه قبلی','دریافت نسخه تازه','بررسی و اقدام مجدد'],['تطبیق ناموفق','بازگشت بانک','انتظار تطبیق','پیگیری بدون پرداخت مجدد'],['اصلاح دوره بسته','رد ثبت در ماه بسته','انتخاب دوره باز','ثبت با مرجع اصلی'],['تغییر بعد از شمارش','رد توکن قدیمی','مرور مجدد','شمارش','بستن'],['بازرسی','ثبت بازدید کارشناسی','اشتراک','اعلام رفع توسط غرفه','تأیید بهداشت'],['وظیفه','صدور مدیر','گزارش در موعد توسط مسئول','بررسی مدیر'],['سفارش چندغرفه‌ای','سبد','ثبت سفارش','تأیید فیش‌ها','پخت','بسته‌بندی','تحویل با کنترل وصول'],['صندوق','افتتاح نشست','فروش','دریافت نقد و کارت','کنترل مانده','بستن نشست'],['تسویه','تحویل در دوره','فروش و اصلاحیه','سهم هزینه','کسر واریز','بستن توسط مدیر'],['چاپ','سفارش و نسخه','انتخاب مقصد','صف','نتیجه چاپ'],['همگام‌سازی','رویداد شعبه','انتقال','صندوق ورودی','ثبت موقعیت'],['کارتابل','پیش‌نویس','گیرنده','ارسال','رسید مشاهده']].map(([title,...steps])=>'<h2>'+title+'</h2>'+arrows(steps)).join('');
}
function detailsFor(page){
 const controls=page.refs.flatMap(file=>data.widgets[file]||[]);
 const summary=page.guide;
 const actions=data.api.flatMap(api=>api.actions??[]).filter(action=>action.routes.includes(page.route));
 const lesson=data.docs.find(doc=>doc.file==='help:'+page.route);
 return '<p>'+esc(summary.summary)+'</p><strong>'+esc(groupRoles(page).map(role=>roles[role]).join('، ')||'کنترل در مقصد')+'</strong>'+
 (page.image?fold('تصویر واقعی محیط آزمایشی','<a target="_blank" rel="noopener" href="'+esc(page.image)+'"><img loading="lazy" alt="'+title(page)+'" src="'+esc(page.image)+'"></a>'):page.guide.roles.includes('redirect')||page.route==='/admin/location'?link('pages',data.pages.find(entry=>entry.route==='/settings')):'<p>تصویر مستقل ثبت نشده است.</p>')+
 (lesson?fold('مراحل و مثال کاربردی',link('docs',lesson)):'')+
 (actions.length?fold('عملیات، مجوز و حالت خطا',operationsTable(actions)):'')+
 '<h2>سناریوی پذیرش</h2><p>'+esc(summary.test)+'</p>'+
 fold('فرم‌ها و کنترل‌های کد · '+number(controls.length),'<p>شامل حالت‌های شرطی و اجزای مشترک است. تطبیق توابع محلی از روی نام انجام می‌شود؛ فراخوانی پویا نیازمند بررسی است.</p>'+grid(['عنصر','عنوان یا عبارت','کارکرد','عملکرد یا مقدار','قید','مرجع','تابع و درخواست احتمالی','آزمون کنترل'],controls))+
 fold('شواهد خواندن و نوشتن در سرویس‌های مرتبط','<p>این فهرست تمام توابع سرویس مرتبط را نشان می‌دهد؛ هر ورود به صفحه الزاماً همه آن‌ها را اجرا نمی‌کند.</p>'+grid(['تابع','عملیات','جدول','مرجع','عبارت یا ستون‌ها'],[page.file,...summary.services.map(name=>'server/'+name+'.ts'),...data.api.filter(item=>item.routes.includes(page.route)).map(item=>item.file)].flatMap(file=>data.evidence[file]??[])))+
 fold('مسیرهای مرتبط و سرویس‌ها',data.api.filter(api=>api.routes.includes(page.route)).map(api=>link('api',api)).join('')+summary.services.map(name=>'<code>server/'+esc(name)+'.ts</code>').join(''))+
 fold('جداول مرتبط با فرایند',data.tables.filter(table=>summary.tables.includes(table.name)).map(table=>link('tables',table)).join(''));
}
function tech(group,item){
 if(group==='maps')return maps(item);
 if(group==='types')return '<p>تعریف نوع در سورس؛ اعتبارسنجی داده ذخیره‌شده باید جداگانه انجام شود.</p>'+grid(['مسیر کلید','نوع','در مدل','مرجع'],item.fields??[])+block(item.sql);
 if(group==='api')return operationsTable(item.actions??[])+block(item.methods.join(' / ')+' '+item.route)+'<p>'+esc(item.summary)+'</p><h2>ورودی‌های قابل تشخیص</h2>'+block(item.fields.join(' · ')||'ارجاع به بدنه یا تابع سرویس')+grid(['شرط یا فرمان','نتیجه یا تابع','مرجع'],item.branches)+fold('کنترل‌های مسیر',block(item.guards.join('\n')))+fold('خروجی‌ها و وضعیت‌ها',block(item.statuses.join(' · ')+'\n'+item.results.join('\n')))+'<h2>صفحات مرتبط</h2>'+relatedPages(item.routes);
 const models={objects:['Stall','Entry','Statement','Formula','Shift','PosSettings','Settings','OfficeLetter','OfficeTemplate','Visit','Duty','GeneralReport','Template','Question','Answer','Defect','Period','PosAddress','PosTab'],orders:['Order','Ticket','Line','DeliveryPoint'],accounts:['Actor'],dishes:['Dish'],stall_pos_sales:['PosReceipt','PosInput'],stall_pos_sessions:['PosSettlement'],events:['Order','Statement'],inbox:['Order','Statement']};
 const types=data.types.filter(type=>models[item.name]?.includes(type.name));
 return grid(['ستون','معنی','نوع','الزام','قیود اولیه'],item.fields)+fold('تعریف اولیه و اصلاحات به ترتیب فایل',block([item.sql,...item.changes].join('\n')))+item.links.map(([from,col,to,target,kind])=>arrows([from+'.'+col,kind||'کلید خارجی',to+'.'+target])).join('')+(types.length?'<h2>مدل‌های مرتبط با JSONB</h2>'+types.map(type=>link('types',type)).join(''):'')+'<h2>صفحات مرتبط</h2>'+data.pages.filter(page=>page.guide.tables.includes(item.name)).map(page=>link('pages',page)).join('');
}
