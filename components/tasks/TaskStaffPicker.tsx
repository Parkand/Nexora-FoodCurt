"use client";
import {Search, UserRound, X} from "lucide-react";
import {useId,useRef,useState} from "react";

export type StaffFilter={person:string;query:string};
type Person={id:string;name:string};
export default function TaskStaffPicker({people,former,value,onApply}:{people:Person[];former:Person[];value:StaffFilter;onApply:(value:StaffFilter)=>void}){
  const dialog=useRef<HTMLDialogElement>(null), title=useId();
  const [draft,setDraft]=useState(value);
  const active=new Set(people.map(item=>item.id));
  const options=[...people,...former.filter(item=>!active.has(item.id))];
  const display=options.find(item=>item.id===value.person)?.name??value.query;
  function open(){setDraft(value);dialog.current?.showModal();}
  return <div className="task-staff">
    <button type="button" className="chip task-control" aria-haspopup="dialog" onClick={open}><Search size={17} aria-hidden="true"/> {display||"جست‌وجوی سالندار"}</button>
    {display&&<button type="button" className="chip task-control" aria-label="پاک کردن فیلتر سالندار" title="پاک کردن فیلتر" onClick={()=>onApply({person:"",query:""})}><X size={16} aria-hidden="true"/></button>}
    <dialog className="task-staff-dialog" ref={dialog} aria-labelledby={title} dir="rtl">
      <header><div><h3 id={title}>جست‌وجوی سالندار</h3><p>نام را وارد کنید یا یک نفر را از فهرست انتخاب کنید.</p></div><button type="button" className="chip task-control" aria-label="بستن" onClick={()=>dialog.current?.close()}><X size={19} aria-hidden="true"/></button></header>
      <form onSubmit={event=>{event.preventDefault();onApply(draft);dialog.current?.close();}}>
        <label className="task-query">نام یا نام خانوادگی<input type="search" value={draft.query} onChange={event=>setDraft({person:"",query:event.target.value})}/></label>
        <div className="task-staff-search-row">
          <div className="task-staff-options" role="group" aria-label="فهرست سالندارها">
            <button type="button" aria-pressed={!draft.person&&!draft.query} onClick={()=>setDraft({person:"",query:""})}><UserRound size={17} aria-hidden="true"/> همهٔ سالندارها</button>
            {options.map(item=><button key={item.id} type="button" aria-pressed={draft.person===item.id} onClick={()=>setDraft({person:item.id,query:""})}><UserRound size={17} aria-hidden="true"/><span>{item.name}</span>{!active.has(item.id)&&<small>همکار سابق</small>}</button>)}
          </div>
          <button type="submit" className="btn task-control task-staff-submit"><Search size={17} aria-hidden="true"/> جست‌وجو</button>
        </div>
      </form>
    </dialog>
  </div>;
}
