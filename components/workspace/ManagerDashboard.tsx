import {db} from "@/server/db";
import Link from "next/link";
const number=(value:number)=>Number(value).toLocaleString("fa-IR");
export default async function ManagerDashboard(){
 const [summary,stalls]=await Promise.all([
 db.query(`SELECT count(*) AS total,count(*) FILTER(WHERE data->>'mode'='delivery' AND data->>'dispatch'='delivered') AS sent,count(*) FILTER(WHERE data->>'dispatch'='route') AS route,count(*) FILTER(WHERE data->>'dispatch'='waiting') AS waiting,count(*) FILTER(WHERE data->>'dispatch'='cancelled') AS cancelled FROM orders`),
 db.query(`WITH deliveries AS (SELECT DISTINCT o.id,t->>'stall' AS stall FROM orders o CROSS JOIN LATERAL jsonb_array_elements(o.data->'tickets') t WHERE o.data->>'dispatch'='delivered' AND o.data->>'mode'='delivery') SELECT s.id,s.data->>'name' AS name,count(d.id)::int AS count FROM objects s LEFT JOIN deliveries d ON d.stall=s.id WHERE s.kind='stall' GROUP BY s.id,s.data->>'name' ORDER BY count DESC,name`)])
 const row=summary.rows[0],peak=Math.max(1,...stalls.rows.map(stall=>stall.count));
 return <div className="stack"><div className="metric-grid">{[["کل سفارش‌ها",row.total],["ارسال تحویل‌شده",row.sent],["در مسیر",row.route],["در انتظار آماده‌سازی",row.waiting],["لغوشده",row.cancelled]].map(([label,value])=><section className="panel" key={label}><small>{label}</small><strong>{number(value)}</strong></section>)}</div><section className="panel"><div className="spread"><h2>ارسال به تفکیک غرفه</h2><Link className="action" href="/operations">بررسی فیش‌ها ←</Link></div><p>هر ارسال تحویل‌شده در آمار کل یک بار و برای هر غرفهٔ مشارکت‌کننده یک بار شمرده می‌شود.</p>{stalls.rows.map(stall=><div className="chart-row" key={stall.id}><span>{stall.name}</span><meter min="0" max={peak} value={stall.count} aria-label={stall.name}/><b>{number(stall.count)}</b></div>)}</section></div>
}
