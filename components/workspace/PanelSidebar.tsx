"use client";
import Link from "next/link";
import { usePathname,useRouter } from "next/navigation";
import {useRef,useState} from "react";
import {Menu,X,LogOut} from "lucide-react";
import type {Actor} from "@/domain/types";
import {navigation} from "@/domain/navigation";
import {post,msg} from "../shared/client";
export default function PanelSidebar({user}:{user:Actor}){
 const path=usePathname(),router=useRouter(),drawer=useRef<HTMLDialogElement>(null);
 const [error,fail]=useState("");
 const links=<><small className="eyebrow">NEXORA PANEL</small><Link className="profile-card" href="/profile" onClick={()=>drawer.current?.close()}>{user.avatar&&<img className="avatar" src={user.avatar} alt=""/>}<span><b>{user.name}</b><small>پروفایل من ←</small></span></Link><button type="button" className="action row" onClick={async()=>{try{await post("logout",{});drawer.current?.close();router.replace("/login");router.refresh()}catch(error){fail(msg(error))}}}><LogOut size={16}/>خروج از حساب</button><nav aria-label="صفحات پنل">{navigation(user).map(item=><Link aria-current={path===item.href?"page":undefined} key={item.href} href={item.href} onClick={()=>drawer.current?.close()}>{item.title}</Link>)}</nav>{error&&<p role="alert">{error}</p>}</>;
 return <><aside className="panel-sidebar">{links}</aside><div className="mobile-panel-nav"><button className="action row" onClick={()=>drawer.current?.showModal()} aria-haspopup="dialog"><Menu size={18}/> منوی پنل</button><dialog className="panel-drawer" ref={drawer} aria-label="منوی پنل" onClick={event=>{if(event.target===drawer.current&&event.clientX<drawer.current.getBoundingClientRect().left)drawer.current.close()}}><button className="icon" aria-label="بستن منو" onClick={()=>drawer.current?.close()}><X size={18}/></button>{links}</dialog></div></>;
}
