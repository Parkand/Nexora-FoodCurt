const roles={manager:"مدیر",operations:"عملیات",finance:"مالی",stall:"غرفه",courier:"پیک",service:"خدمات",hygiene:"بهداشت",tower:"برج",customer:"مشتری",cashier:"صندوق‌دار",guest:"عمومی",device:"دستگاه"};
const groupRoles=page=>Object.keys(roles).filter(role=>page.guide.roles.includes(role)||page.guide.roles.includes("all")&&!(["guest","device","cashier"].includes(role))||page.guide.roles.includes("staff")&&!["customer","guest","device","cashier"].includes(role));
const grid=(columns,rows)=>'<div class="scroll"><table><thead><tr>'+columns.map(col=>'<th>'+esc(col)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(value=>'<td>'+esc(value)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
const fold=(label,body)=>'<details><summary>'+esc(label)+'</summary>'+body+'</details>';
const block=value=>'<pre dir="ltr">'+esc(value)+'</pre>';
const relatedPages=routes=>data.pages.filter(page=>routes.includes(page.route)).map(page=>link('pages',page)).join('');
const arrows=steps=>'<div class="flow">'+steps.map(step=>'<span>'+esc(step)+'</span>').join(' ← ')+'</div>';
function maps(item){
 if(item.name==='access')return '<p>مجوز ورود به صفحه بر اساس کد؛ مجوز عملیات ممکن است محدودتر باشد. مسیرهای انتقالی در مقصد کنترل می‌شوند. نمای فروشگاه برای کارکنان با storefront=1 ممکن است.</p>'+grid(['صفحه',...Object.values(roles)],data.pages.map(page=>[page.route,...Object.keys(roles).map(role=>page.guide.roles.includes('redirect')?'↪':groupRoles(page).includes(role)?'✓':'—')]));
 if(item.name==='tests')return '<p>سناریوهای پیشنهادی برای محیط آزمایشی؛ ثبت تصویر به معنی اجرای آزمون نیست.</p>'+grid(['مسیر','پیش‌شرط نقش','اقدام و نتیجه مورد انتظار'],data.pages.map(page=>[page.route,groupRoles(page).map(role=>roles[role]).join('، '),page.guide.test]));
 if(item.name==='erd')return '<p>از ستون مبدأ به رکورد مرجع؛ روابط منطقی بدون الزام کلید خارجی هستند.</p>'+data.relations.map(([from,col,to,target,kind])=>arrows([from+'.'+col,kind||'کلید خارجی',to+'.'+target])).join('')+'<h2>همه موجودیت‌ها</h2>'+data.tables.map(table=>link('tables',table)).join('');
 return [['سفارش چندغرفه‌ای','سبد','ثبت سفارش','تأیید فیش‌ها','پخت','بسته‌بندی','تحویل با کنترل وصول'],['صندوق','افتتاح نشست','فروش','دریافت نقد و کارت','کنترل مانده','بستن نشست'],['تسویه','تحویل در دوره','فروش و اصلاحیه','سهم هزینه','کسر واریز','بستن توسط مدیر'],['چاپ','سفارش و نسخه','انتخاب مقصد','صف','نتیجه چاپ'],['همگام‌سازی','رویداد شعبه','انتقال','صندوق ورودی','ثبت موقعیت'],['کارتابل','پیش‌نویس','گیرنده','ارسال','رسید مشاهده']].map(([title,...steps])=>'<h2>'+title+'</h2>'+arrows(steps)).join('');
}
function detailsFor(page){
 const controls=page.refs.flatMap(file=>data.widgets[file]||[]);
 const summary=page.guide;
 return '<p>'+esc(summary.summary)+'</p><strong>'+esc(groupRoles(page).map(role=>roles[role]).join('، ')||'کنترل در مقصد')+'</strong>'+
 (page.image?fold('تصویر واقعی محیط آزمایشی','<a target="_blank" rel="noopener" href="'+esc(page.image)+'"><img loading="lazy" alt="'+title(page)+'" src="'+esc(page.image)+'"></a>'):page.guide.roles.includes('redirect')||page.route==='/admin/location'?link('pages',data.pages.find(entry=>entry.route==='/settings')):'<p>تصویر مستقل ثبت نشده است.</p>')+
 '<h2>سناریوی پذیرش</h2><p>'+esc(summary.test)+'</p>'+
 fold('فرم‌ها و کنترل‌های کد · '+number(controls.length),'<p>شامل حالت‌های شرطی و اجزای مشترک است. تطبیق توابع محلی از روی نام انجام می‌شود؛ فراخوانی پویا نیازمند بررسی است.</p>'+grid(['عنصر','عنوان یا عبارت','کارکرد','عملکرد یا مقدار','قید','مرجع','تابع و درخواست احتمالی'],controls))+
 fold('شواهد خواندن و نوشتن در سرویس‌های مرتبط','<p>این فهرست تمام توابع سرویس مرتبط را نشان می‌دهد؛ هر ورود به صفحه الزاماً همه آن‌ها را اجرا نمی‌کند.</p>'+grid(['تابع','عملیات','جدول','مرجع'],[page.file,...summary.services.map(name=>'server/'+name+'.ts'),...data.api.filter(item=>item.routes.includes(page.route)).map(item=>item.file)].flatMap(file=>data.evidence[file]??[])))+
 fold('مسیرهای مرتبط و سرویس‌ها',data.api.filter(api=>api.routes.includes(page.route)).map(api=>link('api',api)).join('')+summary.services.map(name=>'<code>server/'+esc(name)+'.ts</code>').join(''))+
 fold('جداول مرتبط با فرایند',data.tables.filter(table=>summary.tables.includes(table.name)).map(table=>link('tables',table)).join(''));
}
function tech(group,item){
 if(group==='maps')return maps(item);
 if(group==='types')return '<p>تعریف نوع در سورس؛ اعتبارسنجی داده ذخیره‌شده باید جداگانه انجام شود.</p>'+block(item.sql);
 if(group==='api')return block(item.methods.join(' / ')+' '+item.route)+'<p>'+esc(item.summary)+'</p><h2>ورودی‌های قابل تشخیص</h2>'+block(item.fields.join(' · ')||'ارجاع به بدنه یا تابع سرویس')+grid(['شرط یا فرمان','نتیجه یا تابع','مرجع'],item.branches)+fold('کنترل‌های مسیر',block(item.guards.join('\n')))+fold('خروجی‌ها و وضعیت‌ها',block(item.statuses.join(' · ')+'\n'+item.results.join('\n')))+'<h2>صفحات مرتبط</h2>'+relatedPages(item.routes);
 const models={objects:['Stall','Entry','Statement','Formula','Shift','PosSettings','Settings','Letter','Visit','Task'],orders:['Order','Ticket','Line','DeliveryPoint'],accounts:['Actor'],dishes:['Dish'],stall_pos_sales:['PosReceipt','PosInput'],stall_pos_sessions:['PosSettlement'],events:['Order','Statement'],inbox:['Order','Statement']};
 const types=data.types.filter(type=>models[item.name]?.includes(type.name));
 return grid(['ستون','معنی','نوع','الزام','قیود اولیه'],item.fields)+fold('تعریف اولیه و اصلاحات به ترتیب فایل',block([item.sql,...item.changes].join('\n')))+item.links.map(([from,col,to,target,kind])=>arrows([from+'.'+col,kind||'کلید خارجی',to+'.'+target])).join('')+(types.length?'<h2>مدل‌های مرتبط با JSONB</h2>'+types.map(type=>link('types',type)).join(''):'')+'<h2>صفحات مرتبط</h2>'+data.pages.filter(page=>page.guide.tables.includes(item.name)).map(page=>link('pages',page)).join('');
}
