import {digits} from "./rules";
const jalali=new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-latn",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"});
export const faDate=(iso?:string)=>iso?new Intl.DateTimeFormat("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran",dateStyle:"medium"}).format(new Date(iso)):"—";
export function parts(iso:string){return jalali.format(new Date(iso)).replace(/[\u200e\u200f]/g,"")}
export function solarDay(raw:string){const match=/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(digits(raw.trim()));if(!match)return "";const [year,month,day]=match.slice(1).map(Number);if(year<1200||year>1600||month<1||month>12||day<1||day>31)return "";const target=[year,String(month).padStart(2,"0"),String(day).padStart(2,"0")].join("/");let estimate=Date.UTC(year+621,2,20)+(month<=7?(month-1)*31:186+(month-7)*30)*86400000+(day-1)*86400000;for(let delta=-2;delta<=2;delta++){const iso=new Date(estimate+delta*86400000).toISOString().slice(0,10);if(parts(iso)===target)return iso}return ""}
export function periodLabel(key:string){const [year,month]=key.split("-").map(Number);return faDate(key+"-01")+" تا "+faDate(new Date(Date.UTC(year,month,0)).toISOString())}
