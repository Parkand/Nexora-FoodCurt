"use client";
import Link from "next/link";
import {useRef,useState} from "react";
import {UserRound,ChevronDown,LogOut} from "lucide-react";
import {roleNames} from "@/domain/test-accounts";
import type {Actor} from "@/domain/types";
import {post,msg} from "./client";
export default function AccountMenu({user,cashier=false}:{user:Actor;cashier?:boolean}){
 const trigger=useRef<HTMLButtonElement>(null),panel=useRef<HTMLElement>(null),[error,fail]=useState("");
 function position(){const rect=trigger.current?.getBoundingClientRect();if(rect&&panel.current){panel.current.style.top=rect.bottom+6+"px";panel.current.style.right=Math.max(8,Math.min(window.innerWidth-228,window.innerWidth-rect.right))+"px"}}
 return <div><button ref={trigger} onClick={position} type="button" className="signed-name account-trigger" popoverTarget="nx-account">{user.avatar?<img className="avatar" alt="" src={user.avatar}/>:<UserRound size={18}/>}<span><strong>{user.name}</strong><small>{cashier ? "صندوقدار" : roleNames[user.role]}</small></span><ChevronDown size={14}/></button><section ref={panel} id="nx-account" popover="auto" className="head-popup account-popup"><Link className="action row" href="/profile" onClick={()=>panel.current?.hidePopover()}><UserRound size={16}/>پروفایل من</Link><button type="button" className="action row" onClick={async()=>{try{await post("logout",{});window.location.replace("/login")}catch(error){fail(msg(error))}}}><LogOut size={16}/>خروج از حساب</button>{cashier&&<p>خروج از حساب، شیفت باز را نمی‌بندد. برای تسویه از ابزار شیفت در صندوق استفاده کنید.</p>}{error&&<p role="alert">{error}</p>}</section></div>
}
