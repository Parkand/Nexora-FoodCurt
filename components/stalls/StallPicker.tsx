"use client";
import {useState} from "react";import {Store} from "lucide-react";
export type StallOption={id:string;name:string;logo?:string;slot?:number};
export function bySlot(left:StallOption,right:StallOption){return (left.slot??Infinity)-(right.slot??Infinity)||left.name.localeCompare(right.name,"fa")}
export function StallMark({stall}:{stall:StallOption}){return <span className="stall-mark">{stall.logo?<img src={stall.logo} alt=""/>:<Store size={22}/>}</span>}
export default function StallPicker({options,value,onPick,name,initial,multiple,allLabel,label="انتخاب غرفه"}:{options:StallOption[];value?:string|string[];onPick?:(id:string)=>void;name?:string;initial?:string;multiple?:boolean;allLabel?:string;label?:string}){
 const sorted=[...options].sort(bySlot),[local,set]=useState(initial??sorted[0]?.id??""),selected=value??local;
 return <div className="stall-picker" role="group" aria-label={label}>{name&&<input type="hidden" name={name} value={selected}/ >}{(allLabel?[{id:"",name:allLabel} as StallOption,...sorted]:sorted).map(stall=><button type="button" key={stall.id} className="stall-tile" aria-pressed={multiple&&Array.isArray(selected)?selected.includes(stall.id):selected===stall.id} onClick={()=>{set(stall.id);onPick?.(stall.id)}}><StallMark stall={stall}/><b>{stall.name}</b>{stall.slot&&<small>غرفه {stall.slot.toLocaleString("fa-IR")}</small>}</button>)}</div>
}
