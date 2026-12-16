"use client";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Beef, Calculator, Check, ChevronDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Coffee, Drumstick, Fish, IceCreamBowl, ListFilter, MapPin, Minus, Pencil, Pizza, Plus, Printer, ReceiptText, Wallet, RotateCcw, RotateCw, Save, Salad, Sandwich, Search, Settings, Soup, Trash2, UtensilsCrossed, X, type LucideIcon } from "lucide-react";
import { amount, posBusinessDate, posCashLimit, mergePosSlots, orderPosDishes, posPageHasDish, swapPosSlots, posDigits, posTotals, posLayoutLimit, posLayoutSize, posLineLimit, posMobile, posDefaultLookupDelay, posMaxLookupDelay, posRequiresMobile, receiptVatRate, fulfillmentNames, type PosBrowse, type PosBrowseMove, type PosCloseReview, type PosAddress, type PosCustomer, type PosDish, type PosFulfillment, type PosInput, type PosNextNumber, type PosReceipt, type PosSession, type PosSettlement, type PosSettings } from "@/domain/stall-pos";
import s from "./stall-pos.module.css";

type Home = { stall:string; next:PosNextNumber; dishes:PosDish[]; counts:Record<string,number>; settings:PosSettings };
type History = { rows:PosReceipt[]; more:boolean };
const money = (n:number) => `${amount(n)} تومان`;
const normalize = (q:string) => posDigits(q.trim().toLowerCase()).replace(/ي/g,"ی").replace(/ك/g,"ک");
const last = (n:number, size:number) => Math.max(0, Math.ceil(n / size) - 1);
const numeric = (v:string, max=10_000_000_000) => { const str = posDigits(v); return /^\d+$/.test(str) ? Math.min(Number(str), max) : 0; };
function key() {
  if (globalThis.crypto.randomUUID) return globalThis.crypto.randomUUID();
  const b = globalThis.crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const hex = Array.from(b, x => x.toString(16).padStart(2,"0")).join("");
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
class RequestError extends Error { constructor(message:string, public status:number) { super(message); } }
async function api<T>(action:string, data?:unknown, signal?:AbortSignal):Promise<T> {
  const res = await fetch("/api/stall-pos", {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({action,data}), signal});
  const value = await res.json();
  if (!res.ok) throw new RequestError(value.error || "خطا در ارتباط با صندوق", res.status);
  return value as T;
}
const receiptLabel = (r: PosReceipt) => `فیش ${amount(r.number)}`;
const stampTime = new Intl.DateTimeFormat("fa-IR", {timeZone:"Asia/Tehran", hour:"2-digit", minute:"2-digit", hourCycle:"h23"});
const receiptDate = (r:PosReceipt,time=false) => `${posBusinessDate(r.businessDay)}${time?` · ${stampTime.format(new Date(r.created))}`:""}`;
function ticketHeading(r:PosReceipt) { return `${receiptLabel(r)} · ${receiptDate(r,true)}`; }
function SettlementRows({session,summary}:{session:PosSession;summary:PosSettlement}) {
  return <dl className={s.settlement}>
    <div><dt>تاریخ کاری</dt><dd>{posBusinessDate(session.day)}</dd></div>
    <div><dt>فروش ثبت‌شده ({amount(summary.receipts)} فیش)</dt><dd>{money(summary.sales)}</dd></div>
    <div><dt>ماندهٔ پرداخت فیش‌های این جلسه</dt><dd>{money(summary.outstanding)}</dd></div>
    <div><dt>موجودی نقد اول جلسه</dt><dd>{money(session.openingCash)}</dd></div>
    <div><dt>دریافتی نقدی</dt><dd>{money(summary.cash)}</dd></div>
    <div><dt>دریافتی کارت</dt><dd>{money(summary.card)}</dd></div>
    <div><dt>نقد مورد انتظار</dt><dd>{money(summary.expectedCash)}</dd></div>
    {summary.countedCash!==undefined&&<div><dt>نقد شمارش‌شده</dt><dd>{money(summary.countedCash)}</dd></div>}
    {summary.difference!==undefined&&<div><dt>مغایرت (شمارش‌شده منهای مورد انتظار)</dt><dd>{money(summary.difference)}</dd></div>}
  </dl>;
}
const posSettingsChanged = "foodcurt:stall-pos-settings-changed";
function CustomerSummary({mobile,name}:{mobile:string;name:string}) {
  return <span className={s.customerIdentity} dir="rtl"><bdi dir="ltr">{mobile}</bdi>{name&&<><span aria-hidden="true">—</span><bdi>{name}</bdi></>}</span>;
}
const cashFieldValid = (text:string) => /^\d{1,11}$/.test(text) && Number(text)<=posCashLimit;
const due = (r: PosReceipt) => r.returned ? 0 : r.total-r.cash-r.card;
const labels = (r: PosReceipt) => <>{r.edit&&<span className={s.editedTag}>اصلاح‌شده</span>}{r.returned&&<span className={s.returnedTag}>مرجوع</span>}</>;
type AddressForm = Pick<PosAddress,"label"|"zone"|"address"|"deliveryNote"> & {id?:string};
const blankAddress:AddressForm = {label:"",zone:"",address:"",deliveryNote:""};
type FormSnapshot = Pick<PosInput,"mode"|"fulfillment"|"lines"|"phone"|"address"|"zone"|"deliveryNote"|"customerName"|"fee"|"packaging"|"cash"|"card"> & {
  counterPhone:string; counterName:string;
  discount:number; vatChecked:boolean; checkedMobile:string; customer:PosCustomer|null; linePage:number; selectedAddress:string|null;
  paymentView:boolean; phoneView:"menu"|"ticket"; customerOpen:boolean;
};
function tipTarget(target:EventTarget|null) {
  return target instanceof Element ? target.closest<HTMLElement>("[data-pos-tip]") : null;
}
function PosTooltip({target,id,text=target.dataset.posTip}:{target:HTMLElement;id:string;text?:string}) {
  const tip = useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const box=tip.current;
    if(!box) return;
    const previous=target.getAttribute("aria-describedby");
    target.setAttribute("aria-describedby",previous?`${previous} ${id}`:id);
    box.showPopover?.();
    const position=()=>{
      if(!target.isConnected || !target.getClientRects().length){box.style.visibility="hidden";return;}
      const anchor=target.getBoundingClientRect(), {offsetWidth:w,offsetHeight:h}=box;
      const top=anchor.bottom+h+14<=window.innerHeight ? anchor.bottom+6 : anchor.top-h-6;
      box.style.left=`${Math.max(8,Math.min(anchor.right-w,window.innerWidth-w-8))}px`;
      box.style.top=`${Math.max(8,top)}px`;
      box.style.visibility="visible";
    };
    position();
    window.addEventListener("resize",position);
    window.addEventListener("scroll",position,true);
    return ()=>{
      if(previous===null)target.removeAttribute("aria-describedby");else target.setAttribute("aria-describedby",previous);
      window.removeEventListener("resize",position);
      window.removeEventListener("scroll",position,true);
    };
  },[target,id,text]);
  return <span ref={tip} id={id} popover="manual" role="tooltip" className={s.tooltip}>{text}</span>;
}
function IconButton({icon:Icon,label,disabled,onClick,dialog=false,className}:{icon:LucideIcon;label:string;disabled?:boolean;onClick:(event:React.MouseEvent<HTMLButtonElement>)=>void;dialog?:boolean;className?:string}) {
  return <button type="button" className={className?`${s.arrow} ${className}`:s.arrow} data-pos-tip={label} aria-label={label} aria-haspopup={dialog?"dialog":undefined} disabled={disabled} onClick={onClick}><Icon size={21} aria-hidden="true"/></button>;
}
function Arrow({next=false,...props}:{next?:boolean;label:string;disabled?:boolean;onClick:()=>void}) {
  return <IconButton icon={next?ChevronLeft:ChevronRight} {...props}/>;
}
function Pager({page,max,set}:{page:number;max:number;set:(p:number)=>void}) {
  return <div className={s.pager}><Arrow label="صفحهٔ قبلی" disabled={page===0} onClick={()=>set(page-1)}/><span>{amount(page+1)} از {amount(max+1)}</span><Arrow next label="صفحهٔ بعدی" disabled={page>=max} onClick={()=>set(page+1)}/></div>;
}
function useCapacity<T extends HTMLElement>(fallback:number, measure:(el:T)=>number) {
  const element = useRef<T>(null);
  const [size,setSize] = useState(fallback);
  useEffect(()=>{
    const node = element.current;
    if (!node) return;
    const update = () => { if (node.clientWidth && node.clientHeight) setSize(Math.max(1,measure(node))); };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(node);
    return () => observer.disconnect();
  },[measure]);
  return [element,size] as const;
}
const foodArt: { match:RegExp; tone:string; icon:LucideIcon }[] = [
  {match:/پیتزا|pizza/,tone:"baked",icon:Pizza},
  {match:/برگر|همبر|ساندویچ|هات.داگ|burger|sandwich/,tone:"baked",icon:Sandwich},
  {match:/نوشیدنی|کافه|قهوه|لاته|چای|آبمیوه|کوکتل|اسموتی|coffee|drink/,tone:"drink",icon:Coffee},
  {match:/سالاد|سبزیجات|salad/,tone:"fresh",icon:Salad},
  {match:/بستنی|دسر|کیک|dessert/,tone:"sweet",icon:IceCreamBowl},
  {match:/ماهی|میگو|دریایی|fish/,tone:"drink",icon:Fish},
  {match:/مرغ|جوجه|chicken/,tone:"baked",icon:Drumstick},
  {match:/استیک|کباب|گریل|گوشت|steak/,tone:"grill",icon:Beef},
  {match:/سوپ|آش|پاستا|سیب.?زمینی|پیش.?غذا|soup|pasta/,tone:"baked",icon:Soup},
];
function DishThumb({dish}:{dish:PosDish}) {
  const [failed,setFailed] = useState<string[]>([]);
  const src = dish.photos?.find(photo=>!failed.includes(photo));
  const art = foodArt.find(item=>item.match.test(normalize(dish.title))) ?? foodArt.find(item=>item.match.test(normalize(dish.category??"")));
  const Icon = art?.icon ?? UtensilsCrossed;
  return <span className={s.thumb} data-tone={art?.tone??"neutral"} aria-hidden="true">
    <Icon size={28} strokeWidth={1.7}/>
    {src&&<img key={src} src={src} alt="" width={60} height={60} decoding="async" onError={()=>setFailed(previous=>previous.includes(src)?previous:[...previous,src])}/>}
  </span>;
}
const lineCapacity = (el:HTMLElement) => {
  const css = getComputedStyle(el);
  const contentHeight = el.clientHeight - Number.parseFloat(css.paddingTop) - Number.parseFloat(css.paddingBottom);
  return Math.min(24,Math.floor((contentHeight+4)/38));
};
function ReceiptDetail({r,busy,retry,receive,compact=false}:{compact?:boolean;r:PosReceipt;busy:boolean;retry:boolean;receive:(method:"cash"|"card",amount:number)=>void}) {
  const [method,setMethod] = useState<"cash"|"card">("card"), [value,setValue] = useState(0);
  return <div className={s.detail}>
    {!compact&&<><b>{receiptLabel(r)}{labels(r)} · {receiptDate(r,true)} · {money(r.total)}</b><small dir="ltr">{r.code}</small>
    <span>{r.fulfillment?fulfillmentNames[r.fulfillment]:"نوع تحویل ثبت نشده"} · {r.mode==="phone"?"تلفنی":"پیشخوان"}</span>
    <span>{r.returned ? "مرجوع؛ بدون بازپرداخت خودکار" : due(r)>0 ? `ماندهٔ پرداخت‌نشده: ${money(due(r))}` : "تسویه‌شده"}</span>
    {(r.phone||r.customerName)&&<span>{r.customerName}{r.phone&&<> · <bdi>{r.phone}</bdi></>}{r.fulfillment==="delivery"&&<> · {r.zone} · {r.address} {r.deliveryNote}</>}</span>}
    <span>دریافتی نقدی: {money(r.cash)} · کارتی: {money(r.card)}</span></>}
    {!r.returned&&(r.fulfillment==="delivery"&&due(r)>0||retry)&&<div className={s.actions}>
      <select aria-label="روش دریافت" disabled={busy||retry} value={method} onChange={e=>setMethod(e.target.value==="cash"?"cash":"card")}><option value="card">کارت</option><option value="cash">نقد</option></select>
      <input aria-label="مبلغ دریافتی به تومان" disabled={busy||retry} inputMode="numeric" placeholder="مبلغ به تومان" value={value||""} onChange={e=>setValue(numeric(e.target.value))}/>
      <button type="button" disabled={busy||retry} onClick={()=>setValue(due(r))}>کل مانده</button>
      <button type="button" className={s.primary} onClick={()=>receive(method,value)} disabled={busy||!retry&&(value<=0||value>due(r))}>{retry?"پیگیری همان دریافت":"ثبت دریافت"}</button>
    </div>}
  </div>;
}
function DeliveryEditor({r,busy,save}:{r:PosReceipt;busy:boolean;save:(data:object)=>void}) {
  const [name,setName]=useState(r.customerName??""),[zone,setZone]=useState(r.zone),[address,setAddress]=useState(r.address),[note,setNote]=useState(r.deliveryNote);
  return <details className={s.customer} data-order-kind="delivery"><summary><ChevronDown size={16} aria-hidden="true"/> اطلاعات مشترک و ارسال</summary><fieldset className={s.delivery} disabled={busy}>
    <label>شماره موبایل ثبت‌شده<input dir="ltr" value={r.phone} readOnly/></label>
    <label>نام روی فیش<input value={name} maxLength={100} onChange={e=>setName(e.target.value)}/></label>
    <label>محدوده ارسال<input value={zone} maxLength={45} onChange={e=>setZone(e.target.value)}/></label>
    <label className={s.address}>آدرس ارسال<input value={address} maxLength={180} onChange={e=>setAddress(e.target.value)}/></label>
    <label>توضیح نشانی<input value={note} maxLength={100} onChange={e=>setNote(e.target.value)}/></label>
    <IconButton icon={Save} label="ذخیره اطلاعات مشترک و ارسال همین فیش" disabled={name.trim().length<3||!zone.trim()||address.trim().length<6} onClick={()=>save({code:r.code,revision:r.revision??"",customerName:name,zone,address,deliveryNote:note})}/>
  </fieldset></details>;
}
export default function StallPos({initial,settingsPage=false}:{initial:Home;settingsPage?:boolean}) {
  const [phoneView,setPhoneView] = useState<"menu"|"ticket">("menu"), [paymentView,setPaymentView] = useState(false);
  const customerFields = useRef<HTMLDetailsElement>(null);
  const [tip,setTip] = useState<HTMLElement|null>(null), tipId = useId();
  useEffect(()=>{
    if(!tip)return;
    const dismiss=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();setTip(null);}};
    document.addEventListener("keydown",dismiss,true);
    return ()=>document.removeEventListener("keydown",dismiss,true);
  },[tip]);
  const [lineGrid,lineSize] = useCapacity<HTMLDivElement>(1,lineCapacity);
  const receiptEffectId = useRef(0);
  const [pulses,setPulses] = useState<Record<string,{key:number;effect:"add"|"subtract"}>>({});
  const [exits,setExits] = useState<{key:number;id:string;effect:"zero"|"smoke";top:number;height:number;title:string;qty:number}[]>([]);
  const [home,setHome] = useState(initial), [settings,setSettings] = useState(initial.settings), [tab,setTab] = useState("all"), [q,setQ] = useState(""), [page,setPage] = useState(0);
  const [mode,setMode] = useState<PosInput["mode"]>("counter"), [lines,setLines] = useState<PosInput["lines"]>([]), [linePage,setLinePage] = useState(0);
  const [fulfillment,setFulfillment] = useState<PosFulfillment>("dine-in");
  const [phone,setPhone] = useState(""), [address,setAddress] = useState(""), [zone,setZone] = useState(""), [deliveryNote,setDeliveryNote] = useState("");
  const [customerName,setCustomerName] = useState(""), [customer,setCustomer] = useState<PosCustomer|null>(null), [checkedMobile,setCheckedMobile] = useState("");
  const [counterPhone,setCounterPhone]=useState(""), [counterName,setCounterName]=useState("");
  const counterMobile=posMobile(counterPhone);
  const counterPhoneInput=useRef<HTMLInputElement>(null);
  const counterTimer=useRef<number|undefined>(undefined), counterRequest=useRef<AbortController|null>(null);
  const [counterChecked,setCounterChecked]=useState("");
  const [counterLookup,setCounterLookup]=useState<"idle"|"loading"|"found"|"missing"|"error">("idle");
  const cancelCounterLookup=useCallback(()=>{
    window.clearTimeout(counterTimer.current);counterRequest.current?.abort();counterRequest.current=null;
  },[]);
  const checkCounterCustomer=useCallback(async(number:string)=>{
    window.clearTimeout(counterTimer.current);
    if(counterRequest.current)return;
    const request=counterRequest.current=new AbortController();setCounterLookup("loading");
    try {
      const found=await api<PosCustomer|null>("customer",number,request.signal);
      if(request.signal.aborted)return;
      if(found)setCounterName(name=>name.trim()?name:found.name);
      setCounterChecked(number);setCounterLookup(found?"found":"missing");
    } catch {if(!request.signal.aborted)setCounterLookup("error");}
    finally {if(counterRequest.current===request)counterRequest.current=null;}
  },[]);
  function changeCounterPhone(value:string){
    cancelCounterLookup();setCounterPhone(value);
    if(posMobile(value)!==counterMobile){setCounterChecked("");setCounterName("");setCounterLookup("idle");}
    else if(counterLookup==="loading")setCounterLookup("idle");
  }
  const mobile = posMobile(phone), delivery = fulfillment==="delivery";
  const mobileRequired = posRequiresMobile(fulfillment, settings);
  const lookupDelay = settings.lookupDelaySeconds ?? posDefaultLookupDelay;
  const [selectedAddress,setSelectedAddress] = useState<string|null>(null);
  const [addressForm,setAddressForm] = useState<AddressForm|null>(null);
  const [deleteAddress,setDeleteAddress] = useState<PosAddress|null>(null);
  const [customerLookup,setCustomerLookup] = useState<"idle"|"loading"|"error">("idle");
  const lookupTimer=useRef<number|undefined>(undefined), customerRequest=useRef<AbortController|null>(null);
  const selectAddress=useCallback((row?:PosAddress)=>{
    setSelectedAddress(row?.id??null);setZone(row?.zone??"");setAddress(row?.address??"");setDeliveryNote(row?.deliveryNote??"");
  },[]);
  const cancelLookup=useCallback(()=>{
    window.clearTimeout(lookupTimer.current);customerRequest.current?.abort();customerRequest.current=null;
  },[]);
  const checkCustomer=useCallback(async(number:string)=>{
    window.clearTimeout(lookupTimer.current);
    if(customerRequest.current)return;
    const request=customerRequest.current=new AbortController();
    setCustomerLookup("loading");
    try {
      const found=await api<PosCustomer|null>("customer",number,request.signal);
      if(request.signal.aborted)return;
      setCustomer(found);setCustomerName(found?.name??"");setCheckedMobile(number);
      selectAddress(found?.addresses.find(row=>row.preferred));
      setCustomerLookup("idle");
    } catch {if(!request.signal.aborted)setCustomerLookup("error");}
    finally {if(customerRequest.current===request)customerRequest.current=null;}
  },[selectAddress]);
  function changeCustomerPhone(value:string){
    cancelLookup();setCustomerLookup("idle");setPhone(value);
    if(posMobile(value)===mobile)return;
    setCheckedMobile("");setCustomer(null);setCustomerName("");setAddressForm(null);setDeleteAddress(null);selectAddress();
  }
  const [fee,setFee] = useState(0), [discount,setDiscount] = useState(0), [packaging,setPackaging] = useState(0), [vatChecked,setVatChecked] = useState(false), [cash,setCash] = useState(0), [card,setCard] = useState(0);
  const [panel,setPanel] = useState<"history"|"mobile"|"tabs"|"layout"|"print"|"charges"|"new"|"session-open"|"session-close"|"session-report"|null>(null), dialog = useRef<HTMLDialogElement>(null), [draft,setDraft] = useState(initial.settings), [tabIndex,setTabIndex] = useState(0), [layoutQuery,setLayoutQuery] = useState("");
  const [history,setHistory] = useState<History>({rows:[],more:false}), [historyPage,setHistoryPage] = useState(0), [historyQuery,setHistoryQuery] = useState(""), [historyMode,setHistoryMode] = useState(""), [detail,setDetail] = useState<PosReceipt|null>(null), [detailPage,setDetailPage] = useState(0);
  const [busy,setBusy] = useState(false), lock = useRef(false);
  const [toast,setToast] = useState<string|null>(null), [lastMessage,setLastMessage] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(toastTimer.current),[]);
  const [receipt,setReceipt] = useState<PosReceipt|null>(null), [printReceipt,setPrintReceipt] = useState<PosReceipt|null>(null);
  const [shown,setShown] = useState<PosBrowse|null>(null), [shownPage,setShownPage] = useState(0);
  const [editing,setEditing] = useState<{ original:PosBrowse; saved:FormSnapshot }|null>(null);
  const editBase = editing?.original.receipt;
  useEffect(()=>{
    if(delivery&&!shown&&mobile&&checkedMobile!==mobile){
      lookupTimer.current=window.setTimeout(()=>void checkCustomer(mobile),lookupDelay*1000);
    }
    return cancelLookup;
  },[phone,mobile,delivery,shown,checkedMobile,checkCustomer,cancelLookup,lookupDelay]);
  useEffect(()=>{
    if(!settingsPage&&!delivery&&!shown&&counterMobile&&counterChecked!==counterMobile){
      counterTimer.current=window.setTimeout(()=>void checkCounterCustomer(counterMobile),lookupDelay*1000);
    }
    return cancelCounterLookup;
  },[settingsPage,counterPhone,counterMobile,delivery,shown,counterChecked,checkCounterCustomer,cancelCounterLookup,lookupDelay]);
  const storedLines = new Map(editBase?.lines.map(l=>[l.id,l]) ?? []);
  const restoreCustomerOpen = useRef<boolean|null>(null);
  const draftCustomerOpen = useRef(false);
  useEffect(()=>{
    if (restoreCustomerOpen.current !== null) {
      if(customerFields.current) customerFields.current.open=restoreCustomerOpen.current;
      restoreCustomerOpen.current=null;
    }
  },[editing,shown]);
  const [next,setNext] = useState<PosNextNumber|null>(initial.next), [refreshNumber,setRefreshNumber] = useState(0);
  const [sessionCash,setSessionCash] = useState("0"), [closeReview,setCloseReview] = useState<PosCloseReview|null>(null);
  const [shownSettlement,setShownSettlement] = useState<PosSession|null>(null);
  const openingRequest=useRef<{id:string;openingCash:number}|null>(null);
  const session=next?.session;
  const canEditReceipt=(r:PosReceipt)=>!!session&&(!r.sessionId||r.sessionId===session.id);
  const [inlineLayout,setInlineLayout] = useState(false);
  const [layoutTab,setLayoutTab] = useState("all"), [layoutPage,setLayoutPage] = useState(0), [pickedSlot,setPickedSlot] = useState<number|null>(null);
  const dragSlot = useRef<number|null>(null), dragDish = useRef<string|null>(null);
  const modalOpen = !settingsPage && panel !== null;
  useEffect(()=>{
    const el = dialog.current;
    if (!el) return;
    if (modalOpen && !el.open) el.showModal();
    else if (!modalOpen && el.open) el.close();
  },[modalOpen]);
  useEffect(()=>{
    if(settingsPage)return;
    let request:AbortController|undefined;
    const update = async () => {
      if (document.hidden) return;
      request?.abort();
      const current = request = new AbortController();
      try {
        const result = await api<PosNextNumber>("next-number",undefined,current.signal);
        if (!current.signal.aborted) setNext(result);
      } catch { if (!current.signal.aborted) setNext(null); }
    };
    void update();
    const timer = window.setInterval(update,10000);
    document.addEventListener("visibilitychange",update);
    window.addEventListener("focus",update);
    return ()=>{request?.abort();window.clearInterval(timer);document.removeEventListener("visibilitychange",update);window.removeEventListener("focus",update);};
  },[refreshNumber,settingsPage]);
  useEffect(()=>{
    const clear = () => setPrintReceipt(null);
    window.addEventListener("afterprint",clear);
    return () => window.removeEventListener("afterprint",clear);
  },[]);
  const [pending,setPending] = useState<{input:PosInput;print:boolean;sessionId?:string;addressId?:string}|null>(null);
  const [pendingPayment,setPendingPayment] = useState<{key:string;code:string;amount:number;method:"cash"|"card";sessionId?:string}|null>(null);
  const lookup = new Map(home.dishes.map(d=>[d.id,d]));
  const active = settings.tabs.find(t=>t.id===tab);
  const popular = [...home.dishes].filter(d=>(home.counts[d.id]??0)>0).sort((a,b)=>home.counts[b.id]-home.counts[a.id]);
  const slotIds = q.trim() ? home.dishes.filter(d=>normalize(d.title).includes(normalize(q))).map(d=>d.id)
    : active ? mergePosSlots(active.dishes.filter(id=>lookup.has(id)),active.slots)
    : tab==="popular" ? popular.map(d=>d.id) : mergePosSlots(orderPosDishes(home.dishes,settings.allOrder).map(d=>d.id),settings.allSlots);
  const menuMax = last(slotIds.length,posLayoutSize), currentPage = Math.min(page,menuMax);
  const selected = Array.from({length:posLayoutSize},(_,i)=>lookup.get(slotIds[currentPage*posLayoutSize+i]??""));
  const categories = settings.tabs.filter(t=>!t.hidden);
  const pinnedTabs = [{id:"all",name:"همه"},{id:"popular",name:"بیشترین استفاده"}];
  const inTicket = new Set(lines.map(line=>line.id));
  function selectTab(id:string) {setTab(id);setQ("");setPage(0);}
  const lp=Math.min(linePage,last(lines.length,lineSize));
  const vatRate = (editBase && receiptVatRate(editBase)) || (settings.vatRate ?? 0);
  const applyVat = vatChecked && vatRate > 0;
  const totals = posTotals(lines.reduce((a,l)=>a+(storedLines.get(l.id)?.price??lookup.get(l.id)?.price??0)*l.qty,0),discount,delivery?fee:0,packaging,applyVat?vatRate:0);
  const balance = totals.total-cash-card;
  const activeDraft = draft.tabs[tabIndex];
  const layoutCategory = draft.tabs.find(t=>t.id===layoutTab);
  const layoutSlots = panel!=="layout"&&!inlineLayout ? [] : layoutTab==="all" ? mergePosSlots(orderPosDishes(home.dishes,draft.allOrder).map(d=>d.id),draft.allSlots) : mergePosSlots((layoutCategory?.dishes??[]).filter(id=>lookup.has(id)),layoutCategory?.slots);
  const layoutMax = Math.min(Math.ceil(layoutSlots.length/posLayoutSize),posLayoutLimit/posLayoutSize-1);
  const layoutDishes = panel==="layout" ? home.dishes.filter(d=>normalize(d.title).includes(normalize(layoutQuery))) : [];
  function notice(text:string, bad=false) {
    clearTimeout(toastTimer.current);
    setToast(text&&bad?text:null);
    if(text)setLastMessage(text);
    if(text&&bad)toastTimer.current=setTimeout(()=>setToast(null),8000);
  }
  function renderToast() {
    return <div className={s.toastHost}>
      <div className={s.toastLive} role="alert" aria-atomic="true">{toast&&<span>{toast}</span>}</div>
      {toast&&<button type="button" aria-label="بستن پیام" onClick={()=>notice("")}>×</button>}
    </div>;
  }
  function pulse(id:string,effect:"add"|"subtract") {
    const key=++receiptEffectId.current;
    setPulses(current=>({...current,[id]:{key,effect}}));
  }
  function clearPulse(id:string,key?:number) {
    setPulses(current=>{
      if (!current[id] || (key!==undefined && current[id].key!==key)) return current;
      const next={...current};delete next[id];return next;
    });
  }
  function exitLine(id:string,effect:"zero"|"smoke") {
    if (busy || pending || shown) return;
    const item=lines.find(line=>line.id===id);
    if (!item) return;
    const grid=lineGrid.current;
    const row=grid && Array.from(grid.children).find(node=>(node as HTMLElement).dataset.posLine===id);
    if (grid && row) {
      const bounds=row.getBoundingClientRect();
      if (bounds.height>0) {
        const exit={key:++receiptEffectId.current,id,effect,top:bounds.top-grid.getBoundingClientRect().top+grid.scrollTop,height:bounds.height,title:storedLines.get(id)?.title??lookup.get(id)?.title??id,qty:item.qty};
        setExits(current=>[...current.filter(other=>other.id!==id).slice(-7),exit]);
      }
      if (row.contains(document.activeElement)) grid.focus({preventScroll:true});
    }
    clearPulse(id);
    setLines(current=>current.filter(line=>line.id!==id));
  }
  function qty(id:string, delta:number) {
    if (busy || pending || shown) return;
    const at = lines.findIndex(l=>l.id===id);
    if(delta>0 && !lookup.get(id)?.available && (at<0 || lines[at].qty>=(storedLines.get(id)?.qty??0))) return;
    if (at<0) {
      if(delta>0 && lines.length<posLineLimit) {
        setExits(current=>current.filter(exit=>exit.id!==id));
        setLines(current=>[...current,{id,qty:1,note:""}]);setLinePage(Math.floor(lines.length/lineSize));pulse(id,"add");
      }
      return;
    }
    const next=Math.min(99,lines[at].qty+delta);
    if (next===lines[at].qty) return;
    if (next<=0) {exitLine(id,"zero");return;}
    setLines(current=>current.map(l=>l.id===id?{...l,qty:next}:l));pulse(id,delta>0?"add":"subtract");
  }
  function print(r:PosReceipt) { setPrintReceipt(r); requestAnimationFrame(()=>requestAnimationFrame(()=>window.print())); }
  function reset() { cancelCounterLookup();setCounterChecked("");setCounterLookup("idle");setCounterPhone("");setCounterName("");cancelLookup();setCustomerLookup("idle");setSelectedAddress(null);setAddressForm(null);setDeleteAddress(null);setPulses({});setExits([]);setLines([]);setLinePage(0);setPhone("");setCustomerName("");setCustomer(null);setCheckedMobile("");setAddress("");setZone("");setDeliveryNote("");setFee(0);setDiscount(0);setPackaging(0);setVatChecked(false);setCash(0);setCard(0);setMode("counter");setFulfillment("dine-in"); }
  async function operation(fn:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;setBusy(true);notice("");
    try { await fn(); } catch(e) { notice(e instanceof RequestError ? e.message : "ارتباط قطع شد؛ وضعیت فیش را بررسی کنید",true); }
    finally { lock.current=false;setBusy(false); }
  }
  function applySessionStatus(value:PosNextNumber) {setNext(value);setRefreshNumber(n=>n+1);}
  function startSession() {
    if(!cashFieldValid(sessionCash))return;
    const openingCash=Number(sessionCash);
    const job=openingRequest.current?.openingCash===openingCash?openingRequest.current:{id:key(),openingCash};
    openingRequest.current=job;
    void operation(async()=>{
      applySessionStatus(await api<PosNextNumber>("open-session",job));
      setPanel(null);notice("صندوق باز شد");
    });
  }
  function reviewSession(id:string) {
    void operation(async()=>{setCloseReview(await api<PosCloseReview>("review-session",id));});
  }
  function finishSession() {
    if(!closeReview||!cashFieldValid(sessionCash))return;
    const {session:closing,token}=closeReview;
    void operation(async()=>{
      const updated=await api<PosNextNumber>("close-session",{id:closing.id,token,countedCash:Number(sessionCash)});
      applySessionStatus(updated);
      setShownSettlement(updated.lastClosed);setPanel(updated.lastClosed?"session-report":null);notice("صندوق بسته شد");
    });
  }
  function applyForm(f:FormSnapshot) {
    cancelCounterLookup();setCounterChecked(posMobile(f.counterPhone));setCounterLookup("idle");setCounterPhone(f.counterPhone);setCounterName(f.counterName);
    cancelLookup();setCustomerLookup("idle");setSelectedAddress(f.selectedAddress);setAddressForm(null);setDeleteAddress(null);
    setPulses({});setExits([]);setMode(f.mode);setFulfillment(f.fulfillment);setLines(f.lines);setPhone(f.phone);setAddress(f.address);setZone(f.zone);
    setDeliveryNote(f.deliveryNote);setCustomerName(f.customerName);setFee(f.fee);setDiscount(f.discount);setPackaging(f.packaging);
    setCash(f.cash);setCard(f.card);setVatChecked(f.vatChecked);setCustomer(f.customer);setCheckedMobile(f.checkedMobile);
    setLinePage(f.linePage);setPaymentView(f.paymentView);setPhoneView(f.phoneView);restoreCustomerOpen.current=f.customerOpen;
  }
  function editForm(original:PosBrowse) {
    const r=original.receipt;
    if(!editing&&!shown)draftCustomerOpen.current=!!customerFields.current?.open;
    const saved=editing?.saved??{mode,fulfillment,lines,phone,address,zone,deliveryNote,customerName,counterPhone,counterName,fee,discount,packaging,cash,card,vatChecked,customer,checkedMobile,selectedAddress,linePage,paymentView,phoneView,customerOpen:draftCustomerOpen.current};
    if(r.returned||!canEditReceipt(r)){
      if(editing)applyForm(saved);
      setEditing(null);setShown(original);setShownPage(0);setPanel(null);notice("");return;
    }
    setEditing({original,saved});setShown(null);setPanel(null);notice("");
    const isDelivery=r.fulfillment==="delivery";
    applyForm({...r,fulfillment:r.fulfillment??"dine-in",phone:isDelivery?r.phone:"",customerName:isDelivery?r.customerName??"":"",counterPhone:isDelivery?"":r.phone??"",counterName:isDelivery?"":r.customerName??"",discount:r.deduction,packaging:r.packaging??0,
      vatChecked:receiptVatRate(r)>0,customer:null,checkedMobile:isDelivery?r.phone:"",selectedAddress:null,linePage:0,paymentView:false,phoneView:"ticket",customerOpen:false});
  }
  function finishEdit(r?:PosReceipt) {
    if(!editing)return;
    applyForm(editing.saved);setEditing(null);setShown({...editing.original,receipt:r??editing.original.receipt});setShownPage(0);
  }
  function syncReceipt(updated:PosReceipt) {
    setShown(prev=>prev?.receipt.code===updated.code?{...prev,receipt:updated}:prev);
    setDetail(prev=>prev?.code===updated.code?updated:prev);
    setHistory(h=>({...h,rows:h.rows.map(row=>row.code===updated.code?updated:row)}));
    setReceipt(prev=>prev?.code===updated.code?updated:prev);
  }
  async function editFromHistory(r:PosReceipt) {
    if(lock.current||pending||pendingPayment||editing||r.returned)return;
    await operation(async()=>{
      const found=await api<PosBrowse|null>("browse",{move:"exact",code:r.code});
      if(!found) {notice("فیش یافت نشد",true);return;}
      editForm(found);
    });
  }
  async function markReturned(r:PosReceipt) {
    if(lock.current||pending||pendingPayment||r.returned||!canEditReceipt(r))return;
    if(!window.confirm(`فیش ${amount(r.number)} مرجوع شود؟ فیش در تاریخچه باقی می‌ماند و وجهی بازپرداخت نمی‌شود.${editing?" تغییرات ذخیره‌نشدهٔ این فیش کنار گذاشته می‌شوند.":""}`))return;
    await operation(async()=>{
      const updated=await api<PosReceipt>("return",{code:r.code,revision:r.revision??""});
      syncReceipt(updated);if(editing)finishEdit(updated);notice(`${receiptLabel(updated)} مرجوع شد؛ بازپرداخت انجام نشد`);
      try {setHome(await api<Home>("menu"));} catch { /* The return is already committed. */ }
    });
  }
  async function save(wantsPrint:boolean) {
    if(lock.current||shown)return;
    if(!pending && (!session || (editBase?!canEditReceipt(editBase):next?.number==null))) {notice(!session?"ابتدا صندوق را باز کنید":"امکان ثبت فیش در این جلسه وجود ندارد",true);return;}
    if(!pending && editBase && (cash<editBase.cash || card<editBase.card)) {notice("دریافتی قبلی را نمی‌توان کاهش داد یا روش آن را تغییر داد",true);return;}
    if(!pending && (!lines.length || discount>totals.subtotal || balance<0 || !delivery&&balance!==0)) {notice("اقلام و مبلغ پرداخت را بررسی کنید",true);return;}
    if(!pending && delivery && !editing && (addressForm || deleteAddress || (customer && !selectedAddress))) {
      if(customerFields.current)customerFields.current.open=true;
      notice(addressForm||deleteAddress?"ابتدا عملیات نشانی را تمام کنید":"نشانی ارسال را انتخاب کنید",true);return;
    }
    if(!pending && delivery && (!mobile || checkedMobile!==mobile || customerName.trim().length<3 || !zone.trim() || address.trim().length<6)) {
      if(customerFields.current) customerFields.current.open=true;
      notice(!mobile || checkedMobile!==mobile ? "ابتدا شماره موبایل مشتری را بررسی کنید" : "نام، محدوده و آدرس ارسال را کامل کنید",true);
      return;
    }
    if(!pending && !delivery && (mobileRequired || counterPhone.trim()) && !posMobile(counterPhone)) {
      setPhoneView("ticket");setPaymentView(false);
      requestAnimationFrame(()=>{if(customerFields.current)customerFields.current.open=true;counterPhoneInput.current?.focus();});
      notice(mobileRequired?"شمارهٔ موبایل معتبر برای این نوع سفارش الزامی است":"شمارهٔ موبایل را اصلاح یا خالی کنید",true);
      return;
    }
    const job=pending??{print:wantsPrint,sessionId:session?.id,addressId:!editing&&delivery?selectedAddress??undefined:undefined,input:{key:key(),mode,fulfillment,lines,phone:delivery?phone:counterPhone,customerName:delivery?customerName:counterName,address,zone,deliveryNote,fee,deduction:discount,packaging,applyVat,cash,card,expected:totals.total}};
    await operation(async()=>{
      setPending(job);
      try {
        const r=editBase
          ? await api<PosReceipt>("edit",{code:editBase.code,revision:editBase.revision??"",input:job.input})
          : await api<PosReceipt>("sale",{...job.input,sessionId:job.sessionId,addressId:job.addressId});
        setPending(null);
        if(editBase){
          syncReceipt(r);finishEdit(r);notice(`${receiptLabel(r)} اصلاح شد`);
          if(job.print)print(r);
          try {setHome(await api<Home>("menu"));} catch { /* The edit is already committed. */ }
          return;
        }
        setReceipt(r);setRefreshNumber(n=>n+1);reset();notice(`${receiptLabel(r)} ثبت شد`);if(job.print)print(r);
        setHome(h=>{const counts={...h.counts};for(const l of r.lines) counts[l.id]=(Object.hasOwn(counts,l.id)?counts[l.id]:0)+l.qty;return {...h,counts};});
      } catch(e) { if(e instanceof RequestError && e.status===400) setPending(null); throw e; }
    });
  }
  async function mutateAddress(op:"add"|"edit"|"delete", values:AddressForm|{id:string}) {
    if(!customer||checkedMobile!==mobile)return;
    await operation(async()=>{
      const addresses=await api<PosAddress[]>("customer-address",{...values,op,mobile});
      setCustomer({...customer,addresses});
      if(selectedAddress)selectAddress(addresses.find(row=>row.id===selectedAddress));
      setAddressForm(null);setDeleteAddress(null);
      notice(op==="delete"?"نشانی از فهرست حذف شد":"نشانی ذخیره شد");
    });
  }
  async function receive(r:PosReceipt,method:"cash"|"card",amount:number) {
    if(lock.current||r.returned||editing||pending||pendingPayment&&pendingPayment.code!==r.code)return;
    if(!pendingPayment&&!session){notice("برای ثبت دریافتی ابتدا صندوق را باز کنید",true);return;}
    const job=pendingPayment??{code:r.code,key:key(),method,amount,sessionId:session?.id};
    await operation(async()=>{
      setPendingPayment(job);
      try {
        const updated=await api<PosReceipt>("receive",job);
        setPendingPayment(null);setDetail(current=>current?.code===r.code?updated:current);
        setShown(current=>current?.receipt.code===r.code?{...current,receipt:updated}:current);
        setHistory(h=>({...h,rows:h.rows.map(row=>row.code===r.code?updated:row)}));
        setReceipt(last=>last?.code===r.code?updated:last);
        if(delivery&&checkedMobile&&checkedMobile===updated.phone&&customer){
          try {const fresh=await api<PosCustomer|null>("customer",checkedMobile);if(fresh)setCustomer({...customer,outstanding:fresh.outstanding});} catch { /* Payment is already committed. */ }
        }
        notice(due(updated)?"دریافت ثبت شد؛ فیش هنوز مانده دارد":"دریافت ثبت شد؛ فیش تسویه شد");
      } catch(e) { if(e instanceof RequestError&&e.status===400)setPendingPayment(null);throw e; }
    });
  }
  function returnToDraft(){restoreCustomerOpen.current=draftCustomerOpen.current;setShown(null);notice("");}
  function startInvoice(){
    reset();setShown(null);setPaymentView(false);setPhoneView("menu");setPanel(null);
    if(customerFields.current)customerFields.current.open=false;
    notice("فاکتور جدید آمادهٔ ثبت است");
  }
  function newInvoice(){
    if(lock.current||pending||pendingPayment||editing)return;
    setTip(null);
    if(hasDraft)setPanel("new");
    else startInvoice();
  }
  const browsing = editing?.original ?? shown;
  function editIsDirty(r:PosReceipt) {
    return JSON.stringify(lines.map(({id,qty,note})=>({id,qty,note})))!==JSON.stringify(r.lines.map(({id,qty,note})=>({id,qty,note}))) ||
      mode!==r.mode || fulfillment!==(r.fulfillment??"dine-in") || (delivery?phone:counterPhone)!==(r.phone??"") || (delivery?customerName:counterName)!==(r.customerName??"") ||
      zone!==r.zone || address!==r.address || deliveryNote!==r.deliveryNote || fee!==r.fee || discount!==r.deduction ||
      packaging!==(r.packaging??0) || vatChecked!==(receiptVatRate(r)>0) || cash!==r.cash || card!==r.card;
  }
  async function browse(move:PosBrowseMove) {
    if (pending || pendingPayment || lock.current) return;
    if (editBase&&editIsDirty(editBase)&&!window.confirm("تغییرات این فیش ذخیره نشده‌اند. بدون ذخیره ادامه می‌دهید؟"))return;
    if (move==="next" && browsing && !browsing.newer){
      if(editing){applyForm(editing.saved);setEditing(null);}
      returnToDraft();return;
    }
    await operation(async()=>{
      const found=await api<PosBrowse|null>("browse",{move:move==="previous"&&!browsing?"last":move,code:browsing?.receipt.code});
      if(found)editForm(found);
      else notice(browsing?"فیش دیگری در این جهت یافت نشد":"هنوز فیشی ثبت نشده است");
    });
  }
  async function loadHistory(p:number) { await operation(async()=>{const result=await api<History>("history",{query:posDigits(historyQuery),mode:historyMode,page:p});setHistory(result);setHistoryPage(p);setDetail(null);if(!result.rows.length)notice("فیشی یافت نشد.");}); }
  function beginLayout(category:string,initialPage:number) {
    setLayoutTab(category);setLayoutPage(initialPage);setPickedSlot(null);dragSlot.current=null;dragDish.current=null;setLayoutQuery("");setDraft(settings);
  }
  function open(which:NonNullable<typeof panel>) {
    if(which==="layout")beginLayout(settings.tabs.some(t=>t.id===tab&&!t.hidden)?tab:"all",0);
    setPanel(which);setDraft(settings);setTabIndex(0);if(which==="history"){setDetail(null);void loadHistory(0);}
  }
  function swapLayout(from:number,to:number) {
    if(busy)return;
    const slots=swapPosSlots(layoutSlots,from,to);
    setPickedSlot(null);
    if(slots===layoutSlots){if(from!==to&&layoutSlots[from])notice("جابه‌جایی باعث تکرار کالا در یک صفحه می‌شود.",true);return;}
    saveLayoutSlots(slots);
  }
  function saveLayoutSlots(slots:PosSettings["allSlots"], added?:string) {
    setDraft(prev=>layoutTab==="all"?{...prev,allSlots:slots}:{...prev,tabs:prev.tabs.map(t=>t.id===layoutTab?{...t,slots,dishes:added&&!t.dishes.includes(added)?[...t.dishes,added]:t.dishes}:t)});
  }
  function addLayoutDish(id:string,index:number) {
    if(busy||panel!=="layout"||index<0||index>=posLayoutLimit||!lookup.has(id))return;
    setPickedSlot(null);
    if(posPageHasDish(layoutSlots,index,id)){notice("این کالا در این صفحه وجود دارد.",true);return;}
    if(layoutSlots[index]){notice("کالا را روی یک خانهٔ خالی رها کنید.",true);return;}
    const slots=Array.from({length:Math.max(layoutSlots.length,index+1)},(_,i)=>i===index?id:layoutSlots[i]??null);
    saveLayoutSlots(slots,id);
    notice("کالا به چیدمان اضافه شد.");
  }
  function removeLayoutDish(index:number,id:string) {
    if(busy||!layoutCategory||layoutTab==="all")return;
    const slots=layoutSlots.map((value,i)=>i===index?null:value);
    while(slots.length&&slots.at(-1)===null)slots.pop();
    setDraft(prev=>({...prev,tabs:prev.tabs.map(t=>t.id===layoutTab?{...t,slots,dishes:slots.includes(id)?t.dishes:t.dishes.filter(d=>d!==id)}:t)}));
    setPickedSlot(null);notice("کالا از این خانه برداشته شد.");
  }
  function patchTab(patch:Partial<PosSettings["tabs"][number]>) {setDraft({...draft,tabs:draft.tabs.map((t,i)=>i===tabIndex?{...t,...patch}:t)});}
  function moveTab(step:number) {const target=tabIndex+step;if(target<0||target>=draft.tabs.length)return;const next=[...draft.tabs];[next[target],next[tabIndex]]=[next[tabIndex],next[target]];setDraft({...draft,tabs:next});setTabIndex(target);}
  function persist(){void operation(async()=>{const updated=await api<PosSettings>("settings",draft);setSettings(updated);if(settingsPage){try{localStorage.setItem(posSettingsChanged,key());}catch{/* The register can also refresh on focus. */}}if(tab!=="all"&&tab!=="popular"&&!updated.tabs.some(t=>t.id===tab&&!t.hidden))setTab("all");if(panel==="layout")setPage(0);if(inlineLayout){setPage(layoutPage);setInlineLayout(false);}setPanel(null);notice("تنظیمات ذخیره شد");});}
  function renderLayoutGrid() {
    return <ol className={s.layoutGrid} aria-label="پیش‌نمایش جایگاه‌های کالا">
      {Array.from({length:posLayoutSize},(_,i)=>{
        const index=layoutPage*posLayoutSize+i, dish=lookup.get(layoutSlots[index]??"");
        return <li key={index} data-layout-slot={index} data-layout-dish={dish?.id} data-vacant={!dish} data-picked={pickedSlot===index} draggable={!!dish&&!busy}
          onDragStart={e=>{if(!dish||busy){e.preventDefault();return;}dragSlot.current=index;setPickedSlot(null);e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",String(index));}}
          onDragEnd={()=>{dragSlot.current=null;}}
          onDragOver={e=>{if(!busy&&(dragDish.current!==null||(dragSlot.current!==null&&dragSlot.current!==index))){e.preventDefault();e.dataTransfer.dropEffect=dragDish.current!==null?"copy":"move";}}}
          onDrop={e=>{const from=dragSlot.current,id=dragDish.current;if(from===null&&id===null)return;e.preventDefault();dragSlot.current=null;dragDish.current=null;if(id!==null)addLayoutDish(id,index);else if(from!==null)swapLayout(from,index);}}>
          <button type="button" className={s.layoutCard} disabled={busy} aria-pressed={pickedSlot===index} aria-label={`${amount(index+1)}: ${dish?.title??"خانهٔ خالی"}`} onClick={()=>{if(pickedSlot!==null)swapLayout(pickedSlot,index);else if(dish){setPickedSlot(index);notice(`خانهٔ ${amount(index+1)} انتخاب شد؛ مقصد را انتخاب کنید.`);}}}>
            {dish&&<DishThumb dish={dish}/>}<strong>{dish?.title??"خانهٔ خالی"}</strong><small>{amount(index+1)}</small>
          </button>
          {panel==="layout"&&layoutCategory&&dish&&<button type="button" className={s.removeSlot} disabled={busy} aria-label={`برداشتن ${dish.title} از خانهٔ ${amount(index+1)}`} onClick={()=>removeLayoutDish(index,dish.id)}><X size={13} aria-hidden="true"/></button>}
        </li>;
      })}
    </ol>;
  }
  const printStyle = {"--pos-paper":`${settings.paper}mm`} as React.CSSProperties;
  async function saveDelivery(data:object) {
    if(lock.current||pendingPayment)return;
    await operation(async()=>{
      const updated=await api<PosReceipt>("update-delivery",data);
      setShown(prev=>prev?.receipt.code===updated.code?{...prev,receipt:updated}:prev);
      setDetail(prev=>prev?.code===updated.code?updated:prev);
      setHistory(h=>({...h,rows:h.rows.map(row=>row.code===updated.code?updated:row)}));
      setReceipt(prev=>prev?.code===updated.code?updated:prev);
      notice("اطلاعات مشترک و ارسال فیش ذخیره شد");
    });
  }
  const archived=shown?.receipt;
  const heading=archived?ticketHeading(archived):editBase?`${receiptLabel(editBase)} · در حال ویرایش`:next?.number!=null?`فیش ${amount(next.number)} · ثبت‌نشده`:"فیش ثبت‌نشده";
  const viewLines=archived?archived.lines.map(l=>({...l})):lines.map(l=>({...l,title:storedLines.get(l.id)?.title??lookup.get(l.id)?.title??l.id,price:storedLines.get(l.id)?.price??lookup.get(l.id)?.price??0}));
  const vp=archived?Math.min(shownPage,last(viewLines.length,lineSize)):lp;
  const viewTotals=archived?{subtotal:archived.subtotal,total:archived.total}:totals;
  const viewDelivery=archived?archived.fulfillment==="delivery":delivery;
  const sessionLabel=session?"بستن صندوق":"باز کردن صندوق";
  const registerState=next?(session?"صندوق باز است":"صندوق بسته است"):"وضعیت صندوق در دسترس نیست";
  const toolsLocked=busy||!!pending||!!pendingPayment||!!editing||inlineLayout;
  const sessionBlocked=!!session&&lines.length>0;
  const sessionWarning="پیش از بستن صندوق، فیش جاری را ثبت یا پاک کنید.";
  const registerTip=[registerState,next&&posBusinessDate(next.day),sessionBlocked&&sessionWarning,busy?"در حال پردازش…":lastMessage].filter(Boolean).join(" · ");
  const lastClosed=next?.lastClosed?.settlement?next.lastClosed:null;
  const hasDraft=!!(lines.length||discount||packaging||vatChecked||cash||card||phone||customerName||counterPhone||counterName||address||zone||deliveryNote||fee||mode!=="counter"||fulfillment!=="dine-in");
  const [settingsRevision,setSettingsRevision]=useState(0);
  const appliedRevision=useRef(0);
  useEffect(()=>{
    if(settingsPage)return;
    const refresh=()=>setSettingsRevision(n=>n+1);
    const saved=(event:StorageEvent)=>{if(event.key===posSettingsChanged)refresh();};
    window.addEventListener("focus",refresh);
    window.addEventListener("storage",saved);
    return ()=>{window.removeEventListener("focus",refresh);window.removeEventListener("storage",saved);};
  },[settingsPage]);
  useEffect(()=>{
    if(settingsPage||toolsLocked||settingsRevision===appliedRevision.current)return;
    const request=new AbortController();
    void api<Home>("menu",undefined,request.signal).then(refreshed=>{
      if(request.signal.aborted||lock.current)return;
      appliedRevision.current=settingsRevision;
      setHome(refreshed);setSettings(refreshed.settings);
      setTab(current=>current==="all"||current==="popular"||refreshed.settings.tabs.some(t=>t.id===current&&!t.hidden)?current:"all");
    }).catch(()=>{/* Keep current settings; retry on the next focus or save. */});
    return ()=>request.abort();
  },[settingsPage,toolsLocked,settingsRevision]);
  if(settingsPage)return <div className={`${s.station} ${s.settingsPage}`} dir="rtl">
    <header className={s.actions}><h1>تنظیمات صندوق</h1><a href="/stall-pos">بازگشت به صندوق</a></header>
    <div className={s.settingsGroups}>
      <section><h2>مشتری و نوع سفارش</h2><button type="button" disabled={busy} aria-pressed={panel==="mobile"} onClick={()=>open("mobile")}>سیاست دریافت موبایل</button></section>
      <section><h2>چاپ و مبالغ</h2><div className={s.actions}><button type="button" disabled={busy} aria-pressed={panel==="print"} onClick={()=>open("print")}><Printer size={18} aria-hidden="true"/> تنظیم چاپ</button><button type="button" disabled={busy} aria-pressed={panel==="charges"} onClick={()=>open("charges")}>تنظیم مالیات</button></div></section>
      <section><h2>منو و چیدمان</h2><div className={s.actions}><button type="button" disabled={busy} aria-pressed={panel==="tabs"} onClick={()=>open("tabs")}><ListFilter size={18} aria-hidden="true"/> تنظیم تب‌ها</button><button type="button" disabled={busy} aria-pressed={panel==="layout"} onClick={()=>open("layout")}>طراحی چیدمان</button></div></section>
    </div>
    {panel&&<section className={`${s.settingsEditor} ${panel==="layout"?s.layoutDialog:""}`}>
      <div className={s.dialogHead}><h2>{panel==="mobile"?"سیاست دریافت موبایل":panel==="print"?"تنظیم چاپ":panel==="charges"?"تنظیم مالیات":panel==="tabs"?"تنظیم تب‌ها":"طراحی چیدمان کالاها"}</h2><IconButton icon={X} label="بستن تنظیم باز" disabled={busy} onClick={()=>setPanel(null)}/></div>
      {panel==="mobile"&&<form className={s.mobilePolicy} onSubmit={e=>{e.preventDefault();persist();}}>
        <fieldset disabled={busy}>
          <label><input type="checkbox" checked={draft.requireDineInMobile===true} onChange={e=>setDraft({...draft,requireDineInMobile:e.target.checked})}/> موبایل برای سفارش حضوری الزامی باشد</label>
          <label><input type="checkbox" checked={draft.requirePickupMobile===true} onChange={e=>setDraft({...draft,requirePickupMobile:e.target.checked})}/> موبایل برای سفارش بیرون‌بر الزامی باشد</label>
          <label>تأخیر جست‌وجوی خودکار موبایل (ثانیه)<select value={draft.lookupDelaySeconds??posDefaultLookupDelay} onChange={e=>setDraft({...draft,lookupDelaySeconds:Number(e.target.value)})}>{Array.from({length:posMaxLookupDelay+1},(_,seconds)=><option key={seconds} value={seconds}>{amount(seconds)}</option>)}</select></label>
        </fieldset>
        <p>صفر یعنی جست‌وجو بلافاصله پس از تکمیل شمارهٔ معتبر؛ جست‌وجوی دستی همیشه بدون تأخیر است. الزام موبایل حضوری و بیرون‌بر بر سفارش ارسال و دفتر نشانی اثری ندارد.</p>
        <button className={s.primary} disabled={busy}>ذخیره تنظیمات موبایل</button>
      </form>}
      {panel==="charges"&&<><label>نرخ مالیات ارزش افزوده (درصد؛ صفر یعنی غیرفعال)<input inputMode="numeric" value={draft.vatRate??0} onChange={e=>setDraft({...draft,vatRate:numeric(e.target.value,100)})}/></label><button type="button" className={s.primary} disabled={busy} onClick={persist}>ذخیره تنظیم مالیات</button></>}
      {panel==="print"&&<><div className={s.actions}><label>عرض کاغذ <select value={draft.paper} onChange={e=>setDraft({...draft,paper:e.target.value==="58"?58:80})}><option value="58">۵۸ میلی‌متر</option><option value="80">۸۰ میلی‌متر</option></select></label></div><p>انتخاب چاپگر و اندازهٔ کاغذ نهایی در پنجرهٔ چاپ مرورگر انجام می‌شود.</p><button type="button" className={s.primary} disabled={busy} onClick={persist}>ذخیره تنظیم چاپ</button></>}
      {panel==="layout"&&<>
        <label className={s.actions}>تب <select aria-label="تب چیدمان" disabled={busy} value={layoutTab} onChange={e=>{setLayoutPage(0);setPickedSlot(null);dragSlot.current=null;dragDish.current=null;setLayoutTab(e.target.value);}}><option value="all">همه</option>{draft.tabs.filter(t=>!t.hidden).map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <p className={s.layoutHelp}>برای افزودن، کالا را از ستون سمت چپ به خانهٔ خالی بکشید. برای جابه‌جایی بین صفحه‌ها، کارتِ روی شبکه را انتخاب کنید، صفحه را عوض کنید و مقصد را بزنید.</p>
        <div className={s.layoutWorkspace} dir="rtl">
          <section className={s.layoutBoard} aria-label="چیدمان صفحه">
            {renderLayoutGrid()}
            <Pager page={layoutPage} max={Math.max(layoutPage,layoutMax)} set={setLayoutPage}/>
          </section>
          <aside className={s.layoutCatalog} aria-label="فهرست کالاها">
            <label>فهرست کالاها<input type="search" aria-label="جست‌وجوی نام کالا" placeholder="جست‌وجوی نام کالا" value={layoutQuery} onChange={e=>setLayoutQuery(e.target.value)}/></label>
            <ul>{layoutDishes.map(d=><li key={d.id} data-catalog-dish={d.id} draggable={!busy} onDragStart={e=>{if(busy){e.preventDefault();return;}dragSlot.current=null;dragDish.current=d.id;setPickedSlot(null);e.dataTransfer.effectAllowed="copy";e.dataTransfer.setData("text/plain",d.id);}} onDragEnd={()=>{dragDish.current=null;}}>{d.title}</li>)}</ul>
            {!layoutDishes.length&&<p>کالایی پیدا نشد.</p>}
          </aside>
        </div>
        <div className={s.actions}><button type="button" className={s.primary} disabled={busy} onClick={persist}>ثبت طراحی</button><button type="button" disabled={busy} onClick={()=>setPanel(null)}>انصراف</button>{layoutTab==="all"&&!!(draft.allOrder?.length||draft.allSlots?.length)&&<button type="button" disabled={busy} onClick={()=>{setLayoutPage(0);setPickedSlot(null);setDraft(prev=>({...prev,allOrder:undefined,allSlots:undefined}));}}>ترتیب پیش‌فرض «همه»</button>}</div>
      </>}
      {panel==="tabs"&&<><div className={s.actions}><select aria-label="تب برای ویرایش" value={activeDraft?tabIndex:""} onChange={e=>setTabIndex(Number(e.target.value))}>{!draft.tabs.length&&<option value="">هنوز تبی تعریف نشده</option>}{draft.tabs.map((t,i)=><option key={t.id} value={i}>{t.name}</option>)}</select><button type="button" disabled={draft.tabs.length>=40} onClick={()=>{setTabIndex(draft.tabs.length);setDraft({...draft,tabs:[...draft.tabs,{id:key(),name:"دسته جدید",dishes:[]}]});}}>تب تازه</button></div>{activeDraft&&<><div className={s.actions}><input aria-label="نام تب" maxLength={24} value={activeDraft.name} onChange={e=>patchTab({name:e.target.value})}/><Arrow label="انتقال تب به جلو" disabled={tabIndex===0} onClick={()=>moveTab(-1)}/><Arrow next label="انتقال تب به عقب" disabled={tabIndex>=draft.tabs.length-1} onClick={()=>moveTab(1)}/><label><input type="checkbox" checked={!!activeDraft.hidden} onChange={e=>patchTab({hidden:e.target.checked})}/> مخفی</label><button type="button" onClick={()=>{setDraft({...draft,tabs:draft.tabs.filter((_,i)=>i!==tabIndex)});setTabIndex(Math.max(0,tabIndex-1));}}>حذف تب</button></div></>}<button type="button" className={s.primary} disabled={busy} onClick={persist}>ذخیره تب‌ها</button></>}
    </section>}
    {renderToast()}
    <div role="status" aria-atomic="true">{busy?"در حال پردازش…":toast?"":lastMessage}</div>
  </div>;
  return <>
    <div className={s.station} dir="rtl"
      onPointerOver={e=>{if(e.pointerType!=="touch")setTip(tipTarget(e.target));}}
      onPointerOut={e=>{if(tipTarget(e.target)!==tipTarget(e.relatedTarget))setTip(null);}}
      onFocus={e=>setTip(e.target.matches(":focus-visible")?tipTarget(e.target):null)}
      onBlur={()=>setTip(null)} onClickCapture={()=>setTip(null)} onKeyDown={e=>{if(e.key==="Escape")setTip(null);}}>
      <div className={s.top}>
      <nav className={s.receiptNav} aria-label="مدیریت و مرور فاکتورهای صندوق">
        <div className={s.receiptPaging}>
        <button type="button" className={`${s.arrow} ${s.newInvoice}`} data-pos-tip="فیش جدید" aria-label="فیش جدید" disabled={inlineLayout||busy||!!pending||!!pendingPayment||!!editing} aria-haspopup="dialog" onClick={newInvoice}><Plus size={18} aria-hidden="true"/></button>
        <IconButton icon={ChevronLast} label="اولین فیش: قدیمی‌ترین" disabled={busy||!!pending||!!pendingPayment} onClick={()=>void browse("first")}/>
        <IconButton icon={ChevronRight} label="فیش قبلی" disabled={busy||!!pending||!!pendingPayment||!!browsing&&!browsing.older} onClick={()=>void browse("previous")}/>
        <output aria-live="polite" aria-label="شمارهٔ فیش"><b>{shown?amount(shown.receipt.number):editBase?amount(editBase.number):next?.number!=null?amount(next.number):"—"}</b><small>{shown?(shown.receipt.returned?"مرجوع":due(shown.receipt)>0?"مانده":"تسویه"):editing?"ویرایش":"جدید"}</small></output>
        <IconButton icon={ChevronLeft} label={browsing&&!browsing.newer?"بازگشت به فیش در انتظار ثبت":"فیش بعدی"} disabled={busy||!!pending||!!pendingPayment||!browsing} onClick={()=>void browse("next")}/>
        <IconButton icon={ChevronFirst} label="آخرین فیش: جدیدترین" disabled={busy||!!pending||!!pendingPayment} onClick={()=>void browse("last")}/>
        </div>
        {!browsing&&receipt&&!shown&&!editing&&<IconButton icon={Printer} className={s.reprintReceipt} label="چاپ آخرین فیش ثبت‌شده در این نشست" disabled={busy||!!pending||!!pendingPayment} onClick={()=>print(receipt)}/>}
        {browsing&&<div className={s.receiptActions} role="group" aria-label="عملیات فیش ثبت‌شده">
          <IconButton icon={RotateCcw} className={s.returnReceipt} label="مرجوع کردن فیش ثبت‌شده" disabled={busy||!!pending||!!pendingPayment||!!browsing.receipt.returned||!canEditReceipt(browsing.receipt)} onClick={()=>void markReturned(browsing.receipt)}/>
          <IconButton icon={Printer} className={s.reprintReceipt} label="چاپ مجدد فیش" disabled={busy||!!pending||!!pendingPayment} onClick={()=>print(browsing.receipt)}/>
        </div>}
      </nav>
      <nav className={s.tools} aria-label="ابزار صندوق">
        <button type="button" className={`${s.arrow} ${s.registerTool}`} aria-label={sessionLabel} aria-haspopup="dialog" aria-disabled={!next||toolsLocked} data-register-state={next?(session?"open":"closed"):"unknown"} data-pos-tip={registerTip} onClick={()=>{
          if(!next||toolsLocked)return;
          if(sessionBlocked){notice(sessionWarning,true);return;}
          setSessionCash(session?"":"0");setCloseReview(null);openingRequest.current=null;
          setPanel(session?"session-close":"session-open");if(session)reviewSession(session.id);
        }}><Wallet size={21} aria-hidden="true"/><span className={s.registerDot} aria-hidden="true"/></button>
        <button type="button" className={s.arrow} aria-label="آخرین تسویه" aria-haspopup="dialog" aria-disabled={!lastClosed||toolsLocked} data-pos-tip={lastClosed?"آخرین تسویه":"هنوز تسویه‌ای ثبت نشده است"} onClick={()=>{if(lastClosed&&!toolsLocked){setShownSettlement(lastClosed);setPanel("session-report");}}}><Calculator size={21} aria-hidden="true"/></button>
        <IconButton icon={ReceiptText} label="تاریخچهٔ فیش‌ها" disabled={inlineLayout||busy||!!pendingPayment||!!pending||!!editing} onClick={()=>open("history")} dialog/>
        <a href="/stall-pos/settings" target="_blank" rel="noopener noreferrer" className={s.arrow} data-pos-tip="تنظیمات صندوق (تب جدید)" aria-label="تنظیمات صندوق"><Settings size={18} aria-hidden="true"/></a>
      </nav>
      </div>
      <nav className={s.phoneView} aria-label="بخش‌های صندوق"><button type="button" aria-pressed={phoneView==="menu"} onClick={()=>setPhoneView("menu")}>منوی غرفه</button><button type="button" aria-pressed={phoneView==="ticket"} onClick={()=>setPhoneView("ticket")}>فیش ({amount(viewLines.length)})</button></nav>
      <div className={s.workspace} data-view={phoneView}>
        <section className={s.menu} aria-label="منوی غرفه">
          <div className={s.search}>{inlineLayout?<div className={s.actions}><button type="button" className={s.primary} disabled={busy} onClick={persist}>ثبت طراحی</button><button type="button" disabled={busy} onClick={()=>setInlineLayout(false)}>انصراف</button></div>:<><div className={s.searchField}><Search size={16} aria-hidden="true"/><input aria-label="جست‌وجوی غذا" placeholder="جست‌وجو در همهٔ غذاهای غرفه" value={q} onChange={e=>{setQ(e.target.value);setPage(0);}}/></div><IconButton icon={RotateCw} label="به‌روزرسانی منو" disabled={busy||!!pending} onClick={()=>void operation(async()=>{const refreshed=await api<Home>("menu");setHome(refreshed);setSettings(refreshed.settings);if(tab!=="all"&&tab!=="popular"&&!refreshed.settings.tabs.some(t=>t.id===tab&&!t.hidden))setTab("all");notice("منو به‌روز شد");})}/><button type="button" disabled={busy||!!pending||!!pendingPayment||!!editing||!!q.trim()||tab==="popular"||currentPage>=posLayoutLimit/posLayoutSize} onClick={()=>{beginLayout(tab,currentPage);setInlineLayout(true);}}>ویرایش چیدمان</button></>}</div>
          {inlineLayout?<p className={s.layoutHelp}>کالا را بکشید یا ابتدا کالا و سپس مقصد را انتخاب کنید.</p>:<div className={s.tabs} aria-label="دسته‌های غذا">
            {pinnedTabs.map(t=><button type="button" key={t.id} aria-pressed={tab===t.id&&!q} onClick={()=>selectTab(t.id)}>{t.name}</button>)}
            {categories.slice(0,4).map(t=><button type="button" className={s.categoryTab} key={t.id} data-pos-tip={t.name} aria-pressed={tab===t.id&&!q} onClick={()=>selectTab(t.id)}>{t.name}</button>)}
            {categories.length>0&&<select className={s.categoryPicker} data-overflow={categories.length>4} data-active={!q&&categories.some(t=>t.id===tab)} aria-label="انتخاب دستهٔ غذا" value={!q&&categories.some(t=>t.id===tab)?tab:""} onChange={e=>selectTab(e.target.value||"all")}><option value="">دسته‌ها</option>{categories.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select>}
          </div>}
          {inlineLayout?renderLayoutGrid():<div className={s.grid} aria-label="جایگاه‌های کالا">{selected.map((d,i)=>d?<button key={i} type="button" data-pos-tip={d.title} data-in-ticket={inTicket.has(d.id)} disabled={!d.available||busy||!!pending} onClick={()=>qty(d.id,1)}><DishThumb key={JSON.stringify([d.id,d.photos??[]])} dish={d}/><span className={s.dishCopy}><strong>{d.title}</strong><small>{d.available?money(d.price):"ناموجود"}</small></span></button>:<span key={i} className={s.emptySlot} aria-hidden="true" data-empty-slot/> )}</div>}
          {inlineLayout?<Pager page={layoutPage} max={layoutMax} set={setLayoutPage}/>:<div>{!slotIds.length&&<p className={s.empty}>{tab==="popular"&&!q?"پس از ثبت فروش، غذاهای پرکاربرد اینجا نمایش داده می‌شوند.":"غذایی برای نمایش نیست."}</p>}<Pager page={currentPage} max={menuMax} set={setPage}/></div>}
        </section>
        <form className={s.ticket} data-payment={paymentView} noValidate onSubmit={e=>{e.preventDefault();void save(false);}}>
          <nav className={s.ticketView} aria-label="بخش‌های فیش"><button type="button" aria-pressed={!paymentView} onClick={()=>setPaymentView(false)}>اقلام و نوع سفارش</button><button type="button" aria-pressed={paymentView} onClick={()=>setPaymentView(true)}>پرداخت و ثبت</button></nav>
          <fieldset className={s.editable} disabled={busy||!!pending||!!archived}>
            <div className={s.mode}><strong>{heading}{archived?labels(archived):editBase&&labels(editBase)}</strong>{(Object.keys(fulfillmentNames) as PosFulfillment[]).map(type=><button key={type} type="button" data-fulfillment={type} aria-pressed={(archived?archived.fulfillment:fulfillment)===type} onClick={()=>{if(type!==fulfillment){cancelLookup();setCustomerLookup("idle");if(type==="delivery"||delivery){cancelCounterLookup();if(counterLookup==="loading")setCounterLookup("idle");}}setFulfillment(type);setLinePage(0);}}>{fulfillmentNames[type]}</button>)}<button type="button" className={s.modeSwitch} role="switch" aria-label="حالت تلفنی" aria-checked={(archived?.mode??mode)==="phone"} onClick={()=>setMode(mode==="phone"?"counter":"phone")}><span className={s.switchTrack} aria-hidden="true"/><span aria-hidden="true">{(archived?.mode??mode)==="phone"?"تلفنی":"پیشخوان"}</span></button></div>
            <div className={s.lines} ref={lineGrid} aria-label="اقلام فیش" tabIndex={-1}>
              {!viewLines.length&&<p>برای شروع، یک غذا انتخاب کنید.</p>}
              {viewLines.slice(vp*lineSize,(vp+1)*lineSize).map(l=>{
                const effect=archived?undefined:pulses[l.id];
                return <div className={s.line} key={l.id} data-pos-line={l.id}>
                  <div><strong data-pos-tip={l.title}>{l.title}</strong><small data-pos-tip={`واحد: ${money(l.price)}؛ جمع: ${money(l.price*l.qty)}`}>{amount(l.price)} واحد / {amount(l.price*l.qty)} جمع</small></div>
                  <IconButton icon={Plus} className={s.lineAdd} label={`افزایش تعداد ${l.title}`} onClick={()=>qty(l.id,1)}/>
                  <span className={s.lineQty} key={effect?.key??0} data-effect={effect?.effect} onAnimationEnd={e=>{if(effect&&e.target===e.currentTarget)clearPulse(l.id,effect.key);}}><span>{amount(l.qty)}</span></span>
                  <IconButton icon={Minus} className={s.lineSubtract} label={`کاهش تعداد ${l.title}`} onClick={()=>qty(l.id,-1)}/>
                  <input aria-label={`یادداشت ${l.title}`} placeholder="یادداشت" maxLength={100} value={l.note} onChange={e=>setLines(lines.map(row=>row.id===l.id?{...row,note:e.target.value}:row))}/>
                  <IconButton icon={X} label={`حذف ${l.title} از فیش`} onClick={()=>exitLine(l.id,"smoke")}/>
                </div>;
              })}
              {!archived&&exits.map(exit=><div key={exit.key} className={s.lineExit} data-exit={exit.effect} aria-hidden="true" style={{top:exit.top,height:exit.height}}
                onAnimationEnd={e=>{if(e.target===e.currentTarget)setExits(current=>current.filter(item=>item.key!==exit.key));}}>
                <div className={s.exitLabel}><strong>{exit.title}</strong><span>{amount(exit.effect==="zero"?0:exit.qty)}</span></div>
                {exit.effect==="smoke"&&<div className={s.smoke}>{[12,24,36,48,60,72,84].map((left,i)=><span key={left} style={{left:`${left}%`,animationDelay:`${i*12}ms`}}/>)}</div>}
              </div>)}
            </div>
          </fieldset>
          {archived&&!archived.returned&&viewDelivery&&<DeliveryEditor key={`${archived.code}:${archived.revision??""}`} r={archived} busy={busy||!!pendingPayment} save={data=>void saveDelivery(data)}/>}
          <fieldset className={s.editable} style={{flex:"none"}} disabled={busy||!!pending||!!archived}>
            {archived&&!viewDelivery&&(archived.customerName||archived.phone)&&<details className={s.customer} data-order-kind={archived.fulfillment??"dine-in"}>
              <summary><ChevronDown size={16} aria-hidden="true"/> اطلاعات مشتری</summary>
              <div className={s.counterCustomer}>{archived.customerName&&<span>{archived.customerName}</span>}{archived.phone&&<bdi>{archived.phone}</bdi>}</div>
            </details>}
            {!archived&&!viewDelivery&&<details className={s.customer} key="counter-customer" data-order-kind={fulfillment} ref={customerFields} onToggle={e=>{if(!editing)draftCustomerOpen.current=e.currentTarget.open;}}>
              <summary><ChevronDown size={16} aria-hidden="true"/>{counterLookup==="found"&&counterChecked===counterMobile?<CustomerSummary mobile={counterMobile} name={counterName}/>:<>اطلاعات مشتری {mobileRequired&&<small>موبایل الزامی</small>}</>}</summary>
              <div className={s.counterCustomer}>
                <label>نام مشتری (اختیاری)<input maxLength={100} value={counterName} onChange={e=>setCounterName(e.target.value)}/></label>
                <label>شماره موبایل {mobileRequired?"(الزامی)":"(اختیاری)"}<input ref={counterPhoneInput} type="tel" dir="ltr" maxLength={24} aria-required={mobileRequired} value={counterPhone} onChange={e=>changeCounterPhone(e.target.value)}/></label>
                <div className={s.lookup}><button type="button" disabled={!counterMobile||counterChecked===counterMobile||counterLookup==="loading"} onClick={()=>void checkCounterCustomer(counterMobile)}>یافتن اشتراک</button></div>
                {counterLookup!=="idle"&&<p className={s.counterStatus} role="status">{counterLookup==="loading"?"در حال جست‌وجوی اشتراک…":counterLookup==="found"?"اشتراک پیدا شد.":counterLookup==="missing"?"اشتراک پیدا نشد؛ ثبت فیش امکان‌پذیر است.":"جست‌وجو موفق نبود؛ ثبت فیش امکان‌پذیر است."}</p>}
              </div>
            </details>}
            {!archived&&viewDelivery&&<details className={s.customer} key="delivery-customer" data-order-kind="delivery" ref={customerFields} onToggle={e=>{if(!editing)draftCustomerOpen.current=e.currentTarget.open;}}>
              <summary><ChevronDown size={16} aria-hidden="true"/>{customer&&checkedMobile===mobile?<CustomerSummary mobile={mobile} name={customer.name}/>:"اطلاعات مشترک و ارسال"}</summary>
              <div className={`${s.delivery} ${s.customerBody}`}>
                <label>شماره موبایل<input type="tel" dir="ltr" required maxLength={24} value={phone} onChange={e=>changeCustomerPhone(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();if(mobile&&checkedMobile!==mobile)void checkCustomer(mobile);}}}/></label>
                <div className={s.lookup}><button type="button" disabled={!mobile||checkedMobile===mobile||customerLookup==="loading"} onClick={()=>void checkCustomer(mobile)}>یافتن اشتراک</button></div>
                <p className={s.customerStatus} role="status">{customerLookup==="loading"?"در حال جست‌وجوی اشتراک…":customerLookup==="error"?"جست‌وجو موفق نبود؛ دوباره تلاش کنید.":checkedMobile===mobile&&mobile?(customer?`مشترک ثبت‌شده · ماندهٔ غرفه: ${money(customer.outstanding)}`:editing?"اطلاعات ارسال همین فیش را بررسی کنید.":"اشتراک پیدا نشد؛ با ثبت فیش، اشتراک جدید ایجاد می‌شود."):mobile?(lookupDelay===0?"جست‌وجوی خودکار شمارهٔ معتبر":`جست‌وجوی خودکار، ${amount(lookupDelay)} ثانیه پس از آخرین تغییر شماره`): "شمارهٔ موبایل مشتری را وارد کنید."}</p>
                {checkedMobile===mobile&&!!mobile&&<>
                  <label className={s.fullCustomerField}>نام کامل<input required minLength={3} maxLength={100} readOnly={!!customer} value={customerName} onChange={e=>setCustomerName(e.target.value)}/></label>
                  {customer&&!editing?<section className={s.addressBook} aria-label="نشانی‌های ارسال">
                    {addressForm?<>
                      <div className={s.addressHeading}><strong>{addressForm.id?"ویرایش نشانی":"افزودن نشانی"}</strong><span>اطلاعات مقصد را وارد کنید</span></div>
                      <div className={s.addressFields}>
                        <label>عنوان نشانی<input autoFocus maxLength={40} placeholder="مثلاً خانه" value={addressForm.label} onChange={e=>setAddressForm({...addressForm,label:e.target.value})}/></label>
                        <label>محدودهٔ ارسال<input maxLength={45} value={addressForm.zone} onChange={e=>setAddressForm({...addressForm,zone:e.target.value})}/></label>
                        <label className={s.fullCustomerField}>آدرس ارسال<textarea rows={2} maxLength={180} value={addressForm.address} onChange={e=>setAddressForm({...addressForm,address:e.target.value})}/></label>
                        <label className={s.fullCustomerField}>توضیح نشانی <span>(اختیاری)</span><input maxLength={100} value={addressForm.deliveryNote} onChange={e=>setAddressForm({...addressForm,deliveryNote:e.target.value})}/></label>
                      </div>
                      <div className={s.addressActions}><button type="button" className={s.primary} disabled={!addressForm.label.trim()||!addressForm.zone.trim()||addressForm.address.trim().length<6} onClick={()=>void mutateAddress(addressForm.id?"edit":"add",addressForm)}>تأیید و ذخیره</button><button type="button" onClick={()=>setAddressForm(null)}>انصراف</button></div>
                    </>:<>
                      <div className={s.addressHeading}><div><strong>نشانی‌های ارسال</strong><span>{selectedAddress?"مقصد این فیش مشخص است":"مقصد این فیش را انتخاب کنید"}</span></div><button type="button" className={s.addressAdd} disabled={!!deleteAddress} onClick={()=>setAddressForm(blankAddress)}><Plus size={15} aria-hidden="true"/> افزودن نشانی</button></div>
                      {!customer.addresses.length&&<p className={s.addressEmpty}>هنوز نشانی ثبت نشده است.</p>}
                      {customer.addresses.map(row=><article key={row.id} className={s.addressCard} data-selected={selectedAddress===row.id}>
                        <button type="button" className={s.addressChoice} aria-pressed={selectedAddress===row.id} disabled={!!deleteAddress} onClick={()=>selectAddress(row)}>
                          <MapPin className={s.addressPin} size={20} aria-hidden="true"/>
                          <span className={s.addressText}><strong>{row.label}</strong><span className={s.addressZone}>{row.zone}</span><span>{row.address}</span>{row.deliveryNote&&<small>{row.deliveryNote}</small>}</span>
                          <span className={s.addressBadge}>{selectedAddress===row.id?<><Check size={13} aria-hidden="true"/> انتخاب‌شده</>:row.preferred?"پیش‌فرض":"انتخاب"}</span>
                        </button>
                        {deleteAddress?.id===row.id?<div className={s.addressDelete} role="group" aria-label="تأیید حذف نشانی"><p>این نشانی از فهرست حذف می‌شود؛ فیش‌های قبلی تغییر نمی‌کنند.</p><div className={s.addressActions}><button type="button" className={s.danger} onClick={()=>void mutateAddress("delete",{id:row.id})}>حذف نشانی</button><button type="button" onClick={()=>setDeleteAddress(null)}>انصراف</button></div></div>:<div className={s.addressActions}>
                          <button type="button" disabled={!!deleteAddress} aria-label={`ویرایش ${row.label}`} onClick={()=>setAddressForm(row)}><Pencil size={14} aria-hidden="true"/> ویرایش</button><button type="button" className={s.addressRemove} disabled={!!deleteAddress} aria-label={`حذف ${row.label}`} onClick={()=>setDeleteAddress(row)}><Trash2 size={14} aria-hidden="true"/> حذف</button>
                        </div>}
                      </article>)}
                    </>}
                  </section>:<>
                    <label>محدودهٔ ارسال<input required maxLength={45} value={zone} onChange={e=>setZone(e.target.value)}/></label>
                    <label className={s.fullCustomerField}>آدرس ارسال<input required minLength={6} maxLength={180} value={address} onChange={e=>setAddress(e.target.value)}/></label>
                    <label className={s.fullCustomerField}>توضیح نشانی<input maxLength={100} value={deliveryNote} onChange={e=>setDeliveryNote(e.target.value)}/></label>
                  </>}
                </>}
              </div>
            </details>}
            <div className={s.summary}><span>جمع غذا: {money(viewTotals.subtotal)}</span><strong>نهایی: {money(viewTotals.total)}</strong></div>
            <div className={s.pay}>
              <div className={s.payMethods}>
                <div><label htmlFor="pos-cash">نقد</label><div className={s.amountField}><input id="pos-cash" inputMode="numeric" value={(archived ? archived.cash : cash)||""} placeholder="۰" onChange={e=>setCash(numeric(e.target.value))}/><button aria-label="نقدی کامل" data-pos-tip="پرداخت کامل نقدی" type="button" onClick={()=>{setCash(Math.max(editBase?.cash??0,totals.total-(editBase?.card??0)));setCard(editBase?.card??0);}}><Plus size={14} aria-hidden="true"/></button></div></div>
                <div><label htmlFor="pos-card">کارت</label><div className={s.amountField}><input id="pos-card" inputMode="numeric" value={(archived ? archived.card : card)||""} placeholder="۰" onChange={e=>setCard(numeric(e.target.value))}/><button aria-label="کارتی کامل" data-pos-tip="پرداخت کامل کارتی" type="button" onClick={()=>{setCard(Math.max(editBase?.card??0,totals.total-(editBase?.cash??0)));setCash(editBase?.cash??0);}}><Plus size={14} aria-hidden="true"/></button></div></div>
                <small data-settled={(archived?due(archived):balance)===0}>دریافتی: {money(archived?archived.cash+archived.card:cash+card)} · {archived?.returned?"مرجوع؛ بدون بازپرداخت":`مانده: ${money(archived?due(archived):balance)}`}</small>
              </div>
              <div className={s.charges} aria-label="جزئیات مبلغ به تومان">
                <label>تخفیف<input aria-label="مبلغ تخفیف به تومان" inputMode="numeric" value={(archived?archived.deduction:discount)||""} placeholder="۰" onChange={e=>setDiscount(numeric(e.target.value,totals.subtotal))}/></label>
                <label>بسته‌بندی<input aria-label="مبلغ بسته‌بندی به تومان" inputMode="numeric" value={(archived ? archived.packaging : packaging)||""} placeholder="۰" onChange={e=>setPackaging(numeric(e.target.value,100_000_000))}/></label>
                <label>هزینه حمل<input aria-label="هزینه حمل به تومان" disabled={!delivery} inputMode="numeric" value={(archived?archived.fee:delivery?fee:0)||""} placeholder="۰" onChange={e=>setFee(numeric(e.target.value,100_000_000))}/></label>
                {(archived|| vatRate>0)&&<label className={s.taxToggle}><input type="checkbox" checked={archived?!!archived.vat:vatChecked} onChange={e=>setVatChecked(e.target.checked)}/> مالیات ارزش افزوده {(archived?!!archived.vat:applyVat)&&<output>{amount(archived?archived.vat??0:totals.vat)}</output>}</label>}
              </div>
            </div>
          </fieldset>
          <div className={s.linePager} style={{visibility:viewLines.length>lineSize?"visible":"hidden"}}><Pager page={vp} max={last(viewLines.length,lineSize)} set={archived?setShownPage:setLinePage}/></div>
          {archived&&due(archived)>0&&<ReceiptDetail compact key={`${archived.code}:${due(archived)}`} r={archived} busy={busy} retry={pendingPayment?.code===archived.code} receive={(method,value)=>void receive(archived,method,value)}/>}
          {!archived&&<div className={s.submit}>{pending&&!busy?<button type="button" className={s.primary} onClick={()=>void save(false)}>بررسی و تلاش دوباره برای همین فیش</button>:<><button type="button" className={s.primary} disabled={busy||!lines.length||(editBase?!canEditReceipt(editBase):next?.number==null)} onClick={()=>void save(true)}>ثبت و چاپ</button><button type="submit" disabled={busy||!lines.length||(editBase?!canEditReceipt(editBase):next?.number==null)}>ثبت بدون چاپ</button>{editing&&<button type="button" disabled={busy||!!pending} onClick={()=>{finishEdit();notice("ویرایش لغو شد");}}>لغو ویرایش</button>}</>}</div>}

        </form>
      </div>
      {!panel&&renderToast()}
      <span className={s.screenReader} role="status" aria-atomic="true">{busy?"در حال پردازش…":toast?"":lastMessage}</span>
      <dialog ref={dialog} className={s.dialog} aria-labelledby="pos-dialog-title" onCancel={e=>{e.preventDefault();if(!busy&&!pendingPayment)setPanel(null);}}>
      <div className={s.dialogHead}><strong id="pos-dialog-title">{panel==="session-open"?"باز کردن صندوق":panel==="session-close"?"بستن صندوق":panel==="session-report"?"گزارش تسویهٔ صندوق":panel==="new"?"ایجاد فاکتور جدید":panel==="history"?"فیش‌های قبلی":"صندوق غرفه"}</strong><IconButton icon={X} label="بستن" disabled={busy||!!pendingPayment} onClick={()=>setPanel(null)}/></div>
      {panel==="new"&&<><p>فاکتور جاری ثبت نشده است. با ایجاد فاکتور جدید، اقلام و اطلاعات واردشده پاک می‌شوند.</p><div className={s.actions}><button type="button" autoFocus onClick={()=>setPanel(null)}>حفظ فاکتور جاری</button><button type="button" className={s.danger} onClick={startInvoice}>پاک کردن و ایجاد فاکتور جدید</button></div></>}
      {(panel==="session-open"||panel==="session-close"||panel==="session-report")&&<p className={s.registerMessage}>{registerTip}</p>}
      {panel==="session-open"&&<form className={s.detail} onSubmit={e=>{e.preventDefault();startSession();}}>
        <p>تاریخ کاری: {next&&posBusinessDate(next.day)}. اولین فیش این جلسه شمارهٔ ۱ خواهد بود.</p>
        <label>موجودی نقد اول جلسه (تومان)<input inputMode="numeric" maxLength={11} value={sessionCash} onChange={e=>setSessionCash(posDigits(e.target.value).replace(/[^0-9]/g,""))}/></label>
        <button className={s.primary} disabled={busy||!cashFieldValid(sessionCash)}>تأیید و باز کردن</button>
      </form>}
      {panel==="session-close"&&<form className={s.detail} onSubmit={e=>{e.preventDefault();finishSession();}}>
        {closeReview&&<><SettlementRows session={closeReview.session} summary={closeReview.settlement}/>
          <p>دریافتی‌های این جلسه بر اساس زمان دریافت‌اند. علامت مرجوع به معنی بازپرداخت وجه نیست.</p>
          <label>نقد شمارش‌شده (تومان)<input inputMode="numeric" maxLength={11} placeholder="اگر وجه نقد ندارید، صفر وارد کنید" value={sessionCash} onChange={e=>setSessionCash(posDigits(e.target.value).replace(/[^0-9]/g,""))}/></label>
          {cashFieldValid(sessionCash)&&<p>مغایرت: {money(Number(sessionCash)-closeReview.settlement.expectedCash)}</p>}
        </>}
        <div className={s.actions}>
          <button type="button" disabled={busy||!(closeReview?.session.id??session?.id)} onClick={()=>{const id=closeReview?.session.id??session?.id;if(id)reviewSession(id);}}>به‌روزرسانی خلاصه</button>
          <button className={s.danger} disabled={busy||!closeReview||!cashFieldValid(sessionCash)}>تأیید و بستن</button>
        </div>
      </form>}
      {panel==="session-report"&&shownSettlement?.settlement&&<SettlementRows session={shownSettlement} summary={shownSettlement.settlement}/>}
      {panel&&renderToast()}
      {panel==="history"&&(detail?<>
        <ReceiptDetail key={`${detail.code}:${due(detail)}`} r={detail} busy={busy} retry={pendingPayment?.code===detail.code} receive={(method,value)=>void receive(detail,method,value)}/>
        <div className={s.detail}>{detail.lines.slice(detailPage*5,detailPage*5+5).map((l,i)=><span key={i}>{l.title} × {amount(l.qty)} · {money(l.price*l.qty)} {l.note}</span>)}</div>
        <Pager page={detailPage} max={last(detail.lines.length,5)} set={setDetailPage}/>
        <div className={s.actions}><button type="button" disabled={busy||!!pendingPayment} onClick={()=>setDetail(null)}>بازگشت به فهرست</button>{!detail.returned&&<><button type="button" disabled={busy||!!pendingPayment||!!pending} onClick={()=>void editFromHistory(detail)}>{canEditReceipt(detail)?"باز کردن در صندوق":"مشاهده در صندوق"}</button><button type="button" className={s.danger} disabled={busy||!!pendingPayment||!!pending||!canEditReceipt(detail)} onClick={()=>void markReturned(detail)}>مرجوع کردن فیش</button></>}<button type="button" className={s.primary} disabled={busy||!!pendingPayment} onClick={()=>print(detail)}>چاپ همین فیش</button></div>
      </>:<>
        <form className={s.actions} onSubmit={e=>{e.preventDefault();void loadHistory(0);}}><input aria-label="جست‌وجوی فیش" placeholder="شماره فیش، موبایل یا تاریخ میلادی" maxLength={45} value={historyQuery} onChange={e=>setHistoryQuery(e.target.value)}/><select aria-label="منبع سفارش" value={historyMode} onChange={e=>setHistoryMode(e.target.value)}><option value="">همه</option><option value="counter">پیشخوان</option><option value="phone">تلفنی</option></select><button disabled={busy}>جست‌وجو</button></form>
        <div className={s.history}>{history.rows.map(r=><button type="button" key={r.code} onClick={()=>{setDetail(r);setDetailPage(0);}}>{receiptLabel(r)}{labels(r)} · {receiptDate(r)} · {r.fulfillment?fulfillmentNames[r.fulfillment]:"فیش قدیمی"} · {money(r.total)}{due(r)>0&&` · ماندهٔ پرداخت‌نشده: ${money(due(r))}`}</button>)}</div>
        <div className={s.pager}><Arrow label="صفحهٔ قبلی" disabled={busy||!historyPage} onClick={()=>void loadHistory(historyPage-1)}/><span>صفحهٔ {amount(historyPage+1)}</span><Arrow next label="صفحهٔ بعدی" disabled={busy||!history.more} onClick={()=>void loadHistory(historyPage+1)}/></div>
      </>)}
      {tip&&dialog.current?.contains(tip)&&<PosTooltip target={tip} id={tipId}/>}
      </dialog>
      {tip&&!dialog.current?.contains(tip)&&<PosTooltip target={tip} id={tipId} text={tip.hasAttribute("data-register-state")?registerTip:undefined}/>}
    </div>
    {printReceipt&&createPortal(<article className={s.paper} style={printStyle} dir="rtl"><h2>{home.stall}</h2><p><strong>{receiptLabel(printReceipt)}{labels(printReceipt)}</strong> · {receiptDate(printReceipt,true)}</p><p dir="ltr">{printReceipt.code}</p><p>{printReceipt.fulfillment?fulfillmentNames[printReceipt.fulfillment]:"نوع تحویل ثبت نشده"} · {printReceipt.mode==="phone"?"تلفنی":"پیشخوان"}</p>{(printReceipt.phone||printReceipt.customerName)&&<p>{printReceipt.customerName}{printReceipt.phone&&<> · <bdi>{printReceipt.phone}</bdi></>}{printReceipt.fulfillment==="delivery"&&<> · {printReceipt.zone}<br/>{printReceipt.address} {printReceipt.deliveryNote}</>}</p>}<hr/>{printReceipt.lines.map((l,i)=><p key={i}>{l.title} × {amount(l.qty)} — {money(l.price*l.qty)}{l.note&&<small> ({l.note})</small>}</p>)}<hr/><p>جمع غذا: {money(printReceipt.subtotal)}</p><p>تخفیف: {money(printReceipt.deduction)} · ارسال: {money(printReceipt.fee)} · بسته‌بندی: {money(printReceipt.packaging??0)}{(printReceipt.vat??0)>0&&` · مالیات: ${money(printReceipt.vat??0)}`}</p><strong>نهایی: {money(printReceipt.total)}</strong><p>نقد: {money(printReceipt.cash)} · کارت: {money(printReceipt.card)}</p><p>{printReceipt.returned?"مرجوع؛ بدون بازپرداخت خودکار":due(printReceipt)>0?`ماندهٔ پرداخت‌نشده: ${money(due(printReceipt))}`:"تسویه‌شده"}</p></article>,document.body)}
  </>;
}
