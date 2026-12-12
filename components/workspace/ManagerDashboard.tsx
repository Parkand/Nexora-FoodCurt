import {dashboard} from "@/server/dashboard";
import {Spark,Trend,Distribution,fa} from "./DashboardCharts";
import {ShoppingBag,CircleCheck,Bike,CircleAlert,Activity,Zap,Truck,ChartNoAxesColumn,CalendarDays,Store} from "lucide-react";
import Link from "next/link";
import "./dashboard.css";
export default async function ManagerDashboard({period}:{period:string}){
 const range=["week","yesterday"].includes(period)?period:"today",data=await dashboard(range),icons=[ShoppingBag,CircleCheck,Bike,CircleAlert],total=data.stalls.reduce((sum,stall)=>sum+stall.count,0);
 return <div className="ops-dash"><header><div><small className="eyebrow">NEXORA OPERATIONS</small><h1>داشبورد عملیات</h1></div><details className="dash-period"><summary><CalendarDays size={17}/> {({today:"امروز",yesterday:"دیروز",week:"۷ روز اخیر"})[range]} ⌄</summary><nav>{[["today","امروز"],["yesterday","دیروز"],["week","۷ روز اخیر"]].map(([key,label])=><Link key={key} href={"/workspace?period="+key} aria-current={range===key?"page":undefined}>{label}</Link>)}</nav></details></header>
 <div className="dash-kpis">{["کل سفارش‌ها","تحویل‌شده","در مسیر","نیازمند بررسی"].map((label,index)=>{const Icon=icons[index];return <section key={label}><h2><Icon size={20}/>{label}</h2><div><strong>{fa(data.metrics[index])}</strong><Spark values={data.bins.map(bin=>bin.values[index])}/></div></section>})}</div>
 <div className="dash-main"><section><h2><Activity/> روند سفارش و تحویل</h2><Trend bins={data.bins}/></section>
 <section><h2><Zap/> نیازمند اقدام</h2><div className="dash-list">{data.alerts.map(alert=><Link key={alert.code} href={"/operations?code="+encodeURIComponent(alert.code)}><strong>{alert.reason}</strong><small>فاکتور <bdi>{alert.code}</bdi> · {fa(alert.age)} دقیقه از ثبت</small></Link>)}{!data.alerts.length&&<p className="dash-clear"><CircleCheck/> فاکتوری برای پیگیری در این بازه وجود ندارد.</p>}</div></section></div>
 <div className="dash-bottom"><section><h2><Truck/> وضعیت ارسال</h2><Distribution states={data.states}/></section><section><h2><ChartNoAxesColumn/> ارسال به تفکیک غرفه</h2><div className="dash-list">{data.stalls.map(stall=><div className="dash-rank" key={stall.id}>{stall.logo?<img src={stall.logo} alt=""/>:<Store size={21}/>}<b>{stall.name}</b><span><i style={{width:(100*stall.count/(data.stalls[0]?.count||1))+"%"}}/></span><small>{fa(Math.round(stall.count*100/(total||1)))}٪</small><strong>{fa(stall.count)}</strong></div>)}</div><small>ارسال مشترک برای هر غرفهٔ مشارکت‌کننده یک بار شمرده می‌شود.</small></section></div></div>
}
