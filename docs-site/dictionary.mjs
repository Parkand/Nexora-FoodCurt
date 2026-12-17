const names = {
 objects:"مخزن اسناد چندنوعی",dishes:"اقلام منو",orders:"سفارش‌های مجموعه",accounts:"حساب‌های کاربری",sessions:"نشست‌های ورود",attempts:"محدودیت تلاش",events:"رویدادهای خروجی",inbox:"رویدادهای دریافتی",payment_refs:"مراجع پرداخت",reminders:"یادآوری‌ها",notices:"اعلان‌های شخصی",sync_state:"موقعیت همگام‌سازی",stall_pos_customers:"مشتریان غرفه",stall_pos_sales:"فروش مستقیم",stall_pos_receipts_payment:"دریافت بابت فروش",stall_pos_sessions:"شیفت صندوق",stall_pos_cashiers:"صندوق‌داران"
};
const meanings = {
 kind:"نوع سند یا رویداد",id:"شناسه رکورد",data:"محتوای ساختاریافته",normalized:"نام یکسان‌سازی‌شده",code:"کد نمایشی",token_hash:"چکیده نشان سفارش",phone:"تلفن سفارش‌دهنده",request_key:"کلید جلوگیری از ثبت مجدد",rev:"شماره بازبینی سفارش",password_hash:"چکیده رمز عبور",hash:"چکیده نشست",actor:"حساب صاحب نشست",expires:"زمان انقضا",key:"کلید محدودیت",count:"شمار تلاش",until_at:"پایان بازه",seq:"شماره ترتیبی همگام‌سازی",entity:"شناسه موجودیت",version:"نسخه موجودیت",at:"زمان ثبت یا موعد",method:"روش پرداخت",ref:"مرجع تراکنش",order_id:"شناسه سفارش",attempt:"شماره تلاش",recipient:"گیرنده اعلان",message:"متن اعلان",peer:"گره مقابل",stall_id:"شناسه غرفه",mobile:"شماره همراه",full_name:"نام و نام خانوادگی",business_day:"روز کاری",daily_number:"شماره فیش روز یا شیفت",customer_id:"مشتری ثبت‌شده",created_at:"زمان ایجاد",total:"مبلغ کل",digest:"چکیده محتوای فروش",receipt:"نسخه رسید",sale_id:"فروش مربوط",cash:"دریافت نقدی",card:"دریافت کارتی",operator:"ثبت‌کننده دریافت",received_at:"زمان وصول",opened_at:"شروع شیفت",opened_by:"بازکننده صندوق",opening_cash:"وجه ابتدای شیفت",closed_at:"پایان شیفت",closed_by:"بسته‌کننده صندوق",settlement:"نتیجه شمارش و تسویه",session_id:"شناسه شیفت",account_id:"شناسه حساب",active:"فعال بودن",can_adjust:"مجوز اصلاح"
};
export const relations=[
 ["sessions","actor","accounts","id"],["stall_pos_cashiers","account_id","accounts","id"],
 ["stall_pos_sales","customer_id","stall_pos_customers","id"],["stall_pos_sales","session_id,stall_id,business_day","stall_pos_sessions","id,stall_id,business_day"],
 ["stall_pos_receipts_payment","sale_id","stall_pos_sales","id"],["stall_pos_receipts_payment","session_id","stall_pos_sessions","id"],
 ["payment_refs","order_id","orders","id","منطقی"],["notices","recipient","accounts","id","منطقی"],
 ["orders","data.tickets[].stall","objects","stall.id","منطقی"],["dishes","data.stall","objects","stall.id","منطقی"],
 ["stall_pos_sessions","opened_by","accounts","id","منطقی"],["stall_pos_sales","stall_id","objects","stall.id","منطقی"]
];
function splitFields(sql){
 let level=0,start=0;
 const parts=[];
 for(let offset=0;offset<sql.length;offset++){
  if(sql[offset]==="(")level++;
  if(sql[offset]===")")level--;
  if(!level&&sql[offset]===","){parts.push(sql.slice(start,offset).trim());start=offset+1}
 }
 return parts.concat(sql.slice(start).trim());
}
export function dictionary(table,sql){
 table.title=names[table.name]??table.name;
 const body=table.sql.slice(table.sql.indexOf("(")+1,-2);
 const pieces=splitFields(body);
 const extras=[...sql.matchAll(/ALTER TABLE\s+(\w+)\s+ADD COLUMN IF NOT EXISTS ([^;]+)/gi)].filter(match=>match[1]===table.name);
 const composite=body.match(/PRIMARY KEY\s*\(([^)]+)\)/i)?.[1].split(",").map(name=>name.trim())??[];
 table.fields=[...pieces,...extras.map(match=>match[2])].filter(piece=>! /^(CHECK|PRIMARY|UNIQUE|CONSTRAINT|FOREIGN)\b/i.test(piece)).map(piece=>{
  const [name,type,...rest]=piece.split(/\s+/);
  const primary=composite.includes(name)||piece.includes("PRIMARY KEY");
  return [name,meanings[name]??"نیازمند تعریف",type,primary?"کلید اصلی":piece.includes("NOT NULL")?"اجباری":"اختیاری",rest.join(" ")];
 });
 table.changes=[...sql.matchAll(/(?:CREATE (?:UNIQUE )?INDEX IF NOT EXISTS \w+ ON\s+|ALTER TABLE\s+)(\w+)[^;]*;/gi)].filter(match=>match[1]===table.name).map(match=>match[0]);
 table.links=relations.filter(([from,,to])=>from===table.name||to===table.name);
}
