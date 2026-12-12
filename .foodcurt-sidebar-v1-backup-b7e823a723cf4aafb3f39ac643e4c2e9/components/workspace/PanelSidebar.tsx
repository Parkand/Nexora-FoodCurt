"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {useRef} from "react";
import {Menu,X} from "lucide-react";
import type {Actor} from "@/domain/types";
import {navigation} from "@/domain/navigation";
export default function PanelSidebar({user}:{user:Actor}){
 const path=usePathname(),drawer=useRef<HTMLDialogElement>(null);
 const links=<><small className="eyebrow">NEXORA PANEL</small><nav aria-label="صفحات پنل">{navigation(user).map(item=><Link aria-current={path===item.href?"page":undefined} key={item.href} href={item.href} onClick={()=>drawer.current?.close()}>{item.title}</Link>)}</nav></>;
 return <><aside className="panel-sidebar">{links}</aside><div className="mobile-panel-nav"><button className="action row" onClick={()=>drawer.current?.showModal()} aria-haspopup="dialog"><Menu size={18}/> منوی پنل</button><dialog className="panel-drawer" ref={drawer} aria-label="منوی پنل" onClick={event=>{if(event.target===drawer.current&&event.clientX<drawer.current.getBoundingClientRect().left)drawer.current.close()}}><button className="icon" aria-label="بستن منو" onClick={()=>drawer.current?.close()}><X size={18}/></button>{links}</dialog></div></>;
}
