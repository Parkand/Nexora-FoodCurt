"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeft,ArrowRight,ImagePlus,Images,Replace,Star,Trash2} from "lucide-react";
import {maxDishImages} from "@/domain/dish-images";
import {number} from "../shared/client";
import styles from "./gallery.module.css";

export type GalleryItem={key:string;source:string|File};
const accept="image/jpeg,image/png,image/webp";
const label=(text:string)=>({"aria-label":text,title:text});
function Preview({source,large}:{source:string|File;large?:boolean}){
  const [local,setLocal]=useState("");
  useEffect(()=>{
    if(typeof source==="string")return;
    const url=URL.createObjectURL(source);
    setLocal(url);
    return ()=>URL.revokeObjectURL(url);
  },[source]);
  const url=typeof source==="string"?source:local;
  return url?<img className={large?styles.large:styles.thumb} src={url} alt={large?"پیش‌نمایش تصویر غذا":""}/>:null;
}
export default function DishGallery({items,update}:{items:GalleryItem[];update:(items:GalleryItem[])=>void}){
  const [selected,select]=useState(""),[error,setError]=useState("");
  const addInput=useRef<HTMLInputElement>(null),replaceInput=useRef<HTMLInputElement>(null),sequence=useRef(0);
  const active=Math.max(0,items.findIndex(item=>item.key===selected)),item=items[active];
  function add(files:FileList|null,replace=false){
    if(!files?.length||(replace&&!item))return;
    const next=Array.from(files);
    if(next.some(file=>file.size===0||file.size>5*1024*1024)){setError("حجم هر تصویر باید بیش از صفر و حداکثر ۵ مگابایت باشد");return;}
    if(next.some(file=>!accept.split(",").includes(file.type))){setError("فرمت تصویر باید JPEG، PNG یا WebP باشد");return;}
    if(items.length+next.length-(replace?1:0)>maxDishImages){setError("حداکثر پنج تصویر مجاز است");return;}
    const entries=next.map(source=>({source,key:`upload-${++sequence.current}`}));
    const result=items.slice();
    if(replace)result.splice(active,1,...entries);else result.push(...entries);
    update(result);select(entries[0].key);setError("");
  }
  function move(to:number){
    if(!item||to<0||to>=items.length)return;
    const next=items.slice();next.splice(to,0,...next.splice(active,1));
    select(item.key);update(next);
  }
  function remove(){
    const next=items.filter((_,i)=>i!==active);
    update(next);select(next[Math.min(active,next.length-1)]?.key??"");setError("");
  }
  return <section className={styles.gallery} aria-label="گالری تصاویر غذا">
    <header className={styles.heading}><div><Images size={19} aria-hidden="true"/><strong>گالری غذا</strong></div><span>{number(items.length)} از {number(maxDishImages)} تصویر</span></header>
    <div className={styles.stage}>
      {item?<><Preview key={item.key} source={item.source} large/><span className={styles.stageBadge}>{active===0?"کاور":`تصویر ${number(active+1)}`}</span></>:<button type="button" className={styles.empty} onClick={()=>addInput.current?.click()} {...label("افزودن اولین تصویر")}><ImagePlus size={30} aria-hidden="true"/><strong>اولین تصویر را اضافه کنید</strong><small>JPEG، PNG یا WebP · حداکثر ۵ مگابایت</small></button>}
    </div>
    <div className={styles.toolbar} role="group" aria-label="ابزارهای گالری">
      <button className={styles.icon} type="button" {...label("افزودن تصویر")} disabled={items.length>=maxDishImages} onClick={()=>addInput.current?.click()}><ImagePlus size={18} aria-hidden="true"/></button>
      <button className={styles.icon} type="button" {...label("انتخاب به عنوان کاور")} disabled={!item||active===0} onClick={()=>move(0)}><Star size={18} aria-hidden="true"/></button>
      <button className={styles.icon} type="button" {...label("انتقال یک جایگاه جلو")} disabled={!item||active===0} onClick={()=>move(active-1)}><ArrowRight size={18} aria-hidden="true"/></button>
      <button className={styles.icon} type="button" {...label("انتقال یک جایگاه عقب")} disabled={!item||active===items.length-1} onClick={()=>move(active+1)}><ArrowLeft size={18} aria-hidden="true"/></button>
      <button className={styles.icon} type="button" {...label("جایگزینی تصویر انتخابی")} disabled={!item} onClick={()=>replaceInput.current?.click()}><Replace size={18} aria-hidden="true"/></button>
      <button className={`${styles.icon} ${styles.remove}`} type="button" {...label("حذف تصویر انتخابی")} disabled={!item} onClick={remove}><Trash2 size={18} aria-hidden="true"/></button>
    </div>
    {items.length>0&&<div className={styles.items}>{items.map((entry,i)=><button type="button" key={entry.key} onClick={()=>select(entry.key)} aria-pressed={active===i} {...label(`تصویر ${number(i+1)}${i===0?"، کاور":""}`)}>
      <Preview source={entry.source}/>{i===0&&<Star className={styles.coverIcon} size={14} fill="currentColor" aria-hidden="true"/>}
    </button>)}</div>}
    <input ref={addInput} type="file" hidden multiple accept={accept} onChange={event=>{add(event.currentTarget.files);event.currentTarget.value="";}}/>
    <input ref={replaceInput} type="file" hidden accept={accept} onChange={event=>{add(event.currentTarget.files,true);event.currentTarget.value="";}}/>
    {error&&<p className={styles.error} role="alert">{error}</p>}
  </section>;
}
