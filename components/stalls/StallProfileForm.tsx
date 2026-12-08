"use client";
import {LogoFields,logoFile} from "./StallLogoForm";
import {SolarDay} from "../shared/SolarField";
import type {Stall} from "@/domain/types";
import ActionForm from "../shared/ActionForm";
import {post,number} from "../shared/client";
export default function StallProfileForm({stall,slot,available}:{stall?:Stall;slot:number;available:number[]}){
 const membership=stall?.members.findLast(member=>!member.end);
 return <ActionForm label={stall?"ذخیره تغییرات":"ثبت غرفه جدید"} submit={async form=>{const logo=await logoFile(form);return post("manage",{...Object.fromEntries(form),logo,id:stall?.id,version:stall?.profileVersion??0,action:stall?"registry:edit":"registry:create",active:form.has("active"),call:form.has("call"),delivery:form.has("delivery")})}}>
 <h2>{stall?"ویرایش پرونده "+stall.name:"افزودن غرفه به جایگاه "+number(slot)}</h2>
 <div className="field-grid"><label>نام تجاری<input name="name" required maxLength={100} defaultValue={stall?.name}/></label><label>شماره جایگاه<select name="slot" defaultValue={slot}>{available.map(value=><option key={value} value={value}>{number(value)}</option>)}</select></label></div>
 <LogoFields stall={stall}/><label>نوع فعالیت<input name="category" maxLength={100} defaultValue={stall?.category}/></label>
 <div className="field-grid"><label>نام بهره‌بردار<input name="operator" maxLength={120} defaultValue={stall?.operator}/></label><label>مسئول غرفه<input name="contactName" maxLength={120} defaultValue={stall?.contactName}/></label></div>
 <div className="field-grid"><label>موبایل مسئول<input name="phone" type="tel" dir="ltr" defaultValue={stall?.phone}/></label><label>تاریخ شروع همکاری (شمسی)<SolarDay name="startedOn" initial={stall?.startedOn||stall?.members[0]?.start.slice(0,10)||new Date().toISOString().slice(0,10)}/></label></div>
 <fieldset><legend>وضعیت سفارش‌گیری</legend><div className="row"><label><span><input name="active" type="checkbox" defaultChecked={stall?.active!==false}/> غرفه فعال</span></label><label><span><input name="call" type="checkbox" defaultChecked={membership?.call??true}/> عضویت کال‌سنتر</span></label><label><span><input name="delivery" type="checkbox" defaultChecked={membership?.delivery??false}/> عضویت ارسال</span></label></div></fieldset>
 <small>غیرفعال‌کردن سفارش جدید را می‌بندد؛ جایگاه در اختیار همین غرفه باقی می‌ماند.</small>
 </ActionForm>;
}
