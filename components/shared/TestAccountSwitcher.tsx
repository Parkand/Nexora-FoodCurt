"use client";
import {useState} from "react";
import {Repeat2} from "lucide-react";
import {post,msg} from "./client";
import type {Actor} from "@/domain/types";
import {roleNames} from "@/domain/test-accounts";
export default function TestAccountSwitcher({user}:{user:Actor}){
 const [accounts,setAccounts]=useState<Pick<Actor,"id"|"name"|"role">[]>([]);
 const [busy,setBusy]=useState(false),[error,show]=useState("");
 return <div className="head-widget"><button type="button" className="switch-test" popoverTarget="nx-switch"><Repeat2 size={16}/> تغییر کاربر تست</button>
 <section onToggle={async event=>{if(event.newState!=="open")return;setAccounts([]);show("");try{setAccounts(await post<Pick<Actor,"id"|"name"|"role">[]>("test-options",{}))}catch(error){show(msg(error))}}} id="nx-switch" popover="auto" className="head-popup"><h3>تغییر حساب آزمایشی</h3><p>برای ادامهٔ همین گردش، حساب بعدی را انتخاب کنید.</p><form className="form" onSubmit={async event=>{event.preventDefault();setBusy(true);show("");try{const result=await post<{path:string}>("switch-test",{id:new FormData(event.currentTarget).get("account")});window.location.replace(result.path)}catch(error){show(msg(error));setBusy(false)}}}><label>حساب آزمایشی<select name="account" defaultValue="" required><option value="" disabled>انتخاب حساب…</option>{accounts.map(account=><option key={account.id} disabled={account.id===user.id} value={account.id}>{account.name} · {roleNames[account.role]}</option>)}</select></label><button className="btn" disabled={busy}>ورود با حساب انتخابی</button>{error&&<p role="alert">{error}</p>}</form></section></div>
}
