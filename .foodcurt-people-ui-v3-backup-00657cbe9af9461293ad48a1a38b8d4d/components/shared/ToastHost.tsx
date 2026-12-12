"use client";
import {useEffect,useState} from "react";
export default function ToastHost(){const [notice,set]=useState<{message:string;error:boolean}|null>(null);
 useEffect(()=>{let timer:ReturnType<typeof setTimeout>;const show=(event:Event)=>{clearTimeout(timer);set((event as CustomEvent).detail);timer=setTimeout(()=>set(null),4500)};window.addEventListener("nx-toast",show);return()=>{window.removeEventListener("nx-toast",show);clearTimeout(timer)}},[]);
 return <div className="toast-host" aria-live="polite" aria-atomic="true">{notice&&<div data-error={notice.error}><span>{notice.message}</span><button aria-label="بستن پیام" onClick={()=>set(null)}>×</button></div>}</div>}
