import type { Actor, Role } from "./types";
import { staffLoginRoles } from "./access";
export const operationsRoles: Role[] = ["operations", "manager"];
type Destination = {href:string;title:string;detail:string;roles?:Role[];decision?:boolean};
const destinations:Destination[]=[
 {href:"/workspace",title:"میز کار",detail:"نمای کلی پنل"},
 {href:"/settings/printing",title:"تنظیمات چاپ",detail:"مقصدها و مسیرهای چاپ سفارش سایت",roles:["manager"]},
 {href:"/settings",title:"تنظیمات",detail:"تنظیم موقعیت فودکورت",roles:["manager"]},
 {href:"/people",title:"لیست اشخاص",detail:"تعریف همکاران و مدیریت دسترسی ورود",roles:["manager"]},
 {href:"/",title:"منو و سفارش",detail:"مشاهده غذاها و غرفه‌ها",roles:["customer"]},
 {href:"/cart",title:"سبد سفارش",detail:"تکمیل سفارش",roles:["customer"]},
 {href:"/tracking",title:"پیگیری سفارش",detail:"وضعیت سفارش‌ها",roles:["customer"]},

 {href:"/tasks",title:"وظایف سالن و خدمات",detail:"برنامه روزانه و گزارش انجام کار",roles:["service","manager"]},
 {href:"/office",title:"کارتابل اداری",detail:"مکاتبات، درخواست‌ها و پیگیری",roles:["manager","operations","finance","courier","stall","service"]},
 {href:"/reports",title:"کارتابل گزارش‌ها",detail:"ارسال و دریافت گزارش مستقل از مکاتبات",roles:staffLoginRoles},
 {href:"/hygiene",title:"بازرسی بهداشت",detail:"خوداظهاری غرفه، بازرسی کارشناسی و پیگیری نواقص",roles:["stall","hygiene","manager"]},
 {href:"/operations",title:"مرکز عملیات",detail:"فاکتورهای امروز، پرداخت و تحویل",roles:operationsRoles},
 {href:"/operations/history",title:"سابقه فاکتورها",detail:"جست‌وجو و مشاهده فاکتورها بر اساس تاریخ",roles:operationsRoles},
 {href:"/stalls",title:"جایگاه‌ها و پرونده غرفه‌ها",detail:"ظرفیت، واگذاری و بایگانی",roles:["manager"]},
 {href:"/admin",title:"مدیریت عملیات غرفه‌ها",detail:"امتیاز، تعلیق و مجوزها",roles:["manager","operations"],decision:true},
 {href:"/stall-pos",title:"صندوق غرفه",detail:"ثبت فروش حضوری، بیرون‌بر و ارسال",roles:["stall"]},
 {href:"/stall-people",title:"تعریف اشخاص",detail:"مدیریت افراد و نقش‌های همین غرفه",roles:["stall"]},
 {href:"/stall-pos/settings",title:"تنظیمات صندوق",detail:"سیاست موبایل، چاپ، مالیات و چیدمان صندوق",roles:["stall"]},
 {href:"/kitchen",title:"صف آشپزخانه",detail:"تأیید و آماده‌سازی فاکتور",roles:["stall"]},
 {href:"/stall-menu",title:"مدیریت منو",detail:"قیمت و موجودی غذا",roles:["stall","manager"]},
 {href:"/courier",title:"مأموریت‌های پیک",detail:"دریافت بسته و تحویل",roles:["courier"]},
 {href:"/finance",title:"فرمول‌های مالی",detail:"تنظیم و تصویب فرمول",roles:["finance","manager"]},
 {href:"/statements",title:"صورت‌حساب دوره",detail:"سهم هزینه و مانده تسویه",roles:["finance","manager","stall"]},
];
export function navigation(user:Actor){return destinations.filter(item=>(!item.roles||item.roles.includes(user.role))&&(!item.decision||user.role==="manager"||user.decide));}
