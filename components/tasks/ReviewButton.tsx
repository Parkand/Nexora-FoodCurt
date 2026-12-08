"use client";
import {useState} from "react";
import {post,msg} from "../shared/client";
export default function ReviewButton({id,reviewer}:{id:string;reviewer?:string}){
 const [saved,setSaved]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const name=reviewer||saved;
 return <div style={{marginTop:"auto",paddingTop:8}}><button className="btn" style={{width:"100%"}} type="button" disabled={busy||!!name} onClick={async()=>{
 setBusy(true);setError("");try{const result=await post<{reviewer:string}>("task",{id,action:"review"});setSaved(result.reviewer)}catch(reason){setError(msg(reason))}finally{setBusy(false)}
 }}>{name?"بررسی شد · "+name:busy?"در حال ثبت…":"علامت‌گذاری به‌عنوان بررسی‌شده"}</button>{error&&<small role="alert">{error}</small>}</div>
}
