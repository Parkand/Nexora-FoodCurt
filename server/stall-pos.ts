import { createHash, randomBytes, randomUUID, scrypt } from "node:crypto";
import { db, tx, type Conn } from "./db";
import { loadStall } from "./stalls";
import { readCrossPayment, readPosSettings, writeCrossPayment, writePosSettings } from "./pos-settings";
import type { Actor, Dish, Stall } from "@/domain/types";
import { defaultDishImage, isDishImage, maxDishImages } from "@/domain/dish-images";
import { buildPosReceipt, posCashLimit, posCheck, posInput, posKey, posDigits, posLookupMobile, posPayment, posReceiptCode, posRequiresMobile, posRevision, receiptVatRate, posSettings, type PosBrowse, type PosCloseReview, type PosAddress, type PosCustomer, type PosNextNumber, type PosReceipt, type PosSession, type PosSettlement, type PosSettings } from "@/domain/stall-pos";
import type { PosCustomerMatch } from "@/domain/stall-pos";
import { cashierPasswordMin, cashierPrefix, cashierUsernamePattern } from "@/domain/stall-people";
function cashier(user:Actor) { return user.role === "customer" && "posCashier" in user && user.posCashier === true; }
async function membership(c:Query,user:Actor) {
  return (await c.query<{stall_id:string;can_adjust:boolean}>(`SELECT stall_id,can_adjust FROM stall_pos_cashiers WHERE account_id=$1 AND active FOR SHARE`,[user.id])).rows[0];
}
function owner(user:Actor) { posCheck(user.role === "stall" && user.stall, "فقط مسئول همان غرفه مجاز است"); }
async function mayAdjust(c:Query,user:Actor,r:PosReceipt) {
  posCheck(r.operator === user.id, "تغییر فیش صندوقدار دیگر مجاز نیست");
  posCheck(!cashier(user) || (await membership(c,user))?.can_adjust, "مجوز ویرایش و مرجوعی فعال نیست");
}
async function crossPayment(c:Query,stall:string) {
  return readCrossPayment(stall, c);
}
async function receiptScope(c:Query,user:Actor,stall:string) {
  // Other cashiers may only see another operator's outstanding delivery receipts for collection.
  return cashier(user) ? await crossPayment(c,stall) ? "collect" : "own" : "all";
}
const visible = (alias:string, op:string, scope:string) => `(${scope}='all' OR ${alias}.receipt->>'operator'=${op} OR (${scope}='collect' AND NOT (${alias}.receipt ? 'returned') AND ${alias}.receipt->>'fulfillment'='delivery' AND ${alias}.total>(SELECT COALESCE(sum(v.cash+v.card),0) FROM stall_pos_receipts_payment v WHERE v.sale_id=${alias}.id)))`;
export async function posStall(user: Actor, c: Pick<Conn, "query"> = db) {
  const stall = user.role === "stall" ? user.stall : cashier(user) ? (await membership(c,user))?.stall_id : null;
  posCheck(stall, "دسترسی صندوق برای این حساب فعال نیست");
  posCheck(process.env.NODE_ROLE !== "central", "صندوق را در پنل شعبه باز کنید");
  const s: Stall | undefined = await loadStall(c, stall);
  posCheck(s && s.active !== false && !s.archivedAt, "غرفه فعال نیست");
  return s;
}
async function menu(stall: string, c: Pick<Conn, "query"> = db) {
  return ((await c.query("SELECT data FROM dishes WHERE data->>'stall'=$1 ORDER BY data->>'title', id FOR SHARE", [stall])).rows as {data: Dish}[])
    .map(({data: {id, title, price, available, category, image, images}}) => {
      const photos = [...new Set([image, ...(Array.isArray(images) ? images : [])].filter(isDishImage))]
        .filter(src => src !== defaultDishImage || /برگر|burger|همبر/i.test(`${title} ${category}`)).slice(0, maxDishImages);
      return {id, title, price, available, category, photos};
    });
}
function stationSettings(data?: PosSettings): PosSettings { return data ?? { tabs: [], paper: 80 }; }
const tehranDaySql = "(statement_timestamp() AT TIME ZONE 'Asia/Tehran')::date";
type Query = Pick<Conn, "query">;
const sessionColumns = `id,business_day::text AS day,opened_at AS "openedAt",opened_by AS "openedBy",
  opening_cash::float8 AS "openingCash",closed_at AS "closedAt",closed_by AS "closedBy",settlement`;
async function activeSession(c: Query, stall:string, operator:string) {
  return (await c.query<PosSession>(`SELECT ${sessionColumns} FROM stall_pos_sessions WHERE stall_id=$1 AND opened_by=$2 AND closed_at IS NULL`, [stall,operator])).rows[0];
}
async function sessionLock(c:Query, stall:string) {
  await c.query("SELECT pg_advisory_xact_lock(hashtext('stall-pos-session'),hashtext($1))", [stall]);
}
function sessionId(raw:unknown) {
  posCheck(typeof raw==="string" && posKey.test(raw), "شناسهٔ جلسهٔ صندوق نامعتبر است");
  return raw.toLowerCase();
}
function sessionCash(raw:unknown) {
  posCheck(typeof raw==="number" && Number.isSafeInteger(raw) && raw>=0 && raw<=posCashLimit,"مبلغ نقدی معتبر نیست");
  return raw;
}
async function requireSession(c:Query, stall:string, operator:string, expected?:string) {
  const session = await activeSession(c,stall,operator);
  posCheck(session, "صندوق بسته است؛ ابتدا صندوق را باز کنید");
  posCheck(expected === undefined || expected === session.id, "جلسهٔ صندوق تغییر کرده است؛ وضعیت صندوق را بررسی کنید");
  return session;
}
async function nextNumber(stall:string,operator:string,c:Query=db):Promise<PosNextNumber> {
  const {rows:[row]}=await c.query<{day:string;number:number|null;session:PosSession|null;lastClosed:PosSession|null}>(`SELECT
    COALESCE(a.day,${tehranDaySql}::text) AS day,
    CASE WHEN a.id IS NOT NULL THEN (SELECT COALESCE(max(daily_number),0)+1 FROM stall_pos_sales WHERE session_id=a.id) END AS number,
    to_jsonb(a) AS session, to_jsonb(last) AS "lastClosed"
    FROM (SELECT 1) base
    LEFT JOIN (SELECT ${sessionColumns} FROM stall_pos_sessions WHERE stall_id=$1 AND opened_by=$2 AND closed_at IS NULL) a ON true
    LEFT JOIN (SELECT ${sessionColumns} FROM stall_pos_sessions WHERE stall_id=$1 AND opened_by=$2 AND closed_at IS NOT NULL ORDER BY closed_at DESC,id DESC LIMIT 1) last ON true`,[stall,operator]);
  return {...row,number:row.number!==null && row.number<=9999 ? row.number:null};
}
export async function openPosSession(user:Actor,raw:unknown) {
  const x=raw as {id?:unknown; openingCash?:unknown}|null, id=sessionId(x?.id), cash=sessionCash(x?.openingCash);
  return tx(async c=>{
    const stall=await posStall(user,c);
    await sessionLock(c,stall.id);
    const prior=(await c.query<PosSession>(`SELECT ${sessionColumns} FROM stall_pos_sessions WHERE id=$1 AND stall_id=$2`,[id,stall.id])).rows[0];
    if(prior){
      posCheck(prior.openedBy===user.id && prior.openingCash===cash,"شناسهٔ صندوق قبلاً استفاده شده است");
      return nextNumber(stall.id,user.id,c);
    }
    posCheck(!await activeSession(c,stall.id,user.id),"شما از قبل صندوق باز دارید");
    await c.query(`INSERT INTO stall_pos_sessions(id,stall_id,business_day,opened_at,opened_by,opening_cash)
      VALUES($1,$2,${tehranDaySql},statement_timestamp(),$3,$4)`,[id,stall.id,user.id,cash]);
    return nextNumber(stall.id,user.id,c);
  });
}
async function settlementFor(c:Query,session:PosSession):Promise<PosCloseReview> {
  const {rows:[row]}=await c.query<Omit<PosSettlement,"expectedCash" > & { change:string }>(`WITH receipts AS (
    SELECT s.id,s.total,p.amount FROM stall_pos_sales s LEFT JOIN LATERAL (
      SELECT COALESCE(sum(cash+card),0) AS amount FROM stall_pos_receipts_payment WHERE sale_id=s.id
    ) p ON true WHERE s.session_id=$1 AND NOT (s.receipt ? 'returned')
  ) SELECT (SELECT count(*)::float8 FROM receipts) AS receipts,
    (SELECT COALESCE(sum(total),0)::float8 FROM receipts) AS sales,
    (SELECT COALESCE(sum(total-amount),0)::float8 FROM receipts) AS outstanding,
    COALESCE(sum(cash),0)::float8 AS cash,COALESCE(sum(card),0)::float8 AS card,
    COALESCE(max(received_at)::text,'') AS change FROM stall_pos_receipts_payment WHERE session_id=$1`,[session.id]);
  const {change,...parts}=row;
  const settlement={...parts,expectedCash:session.openingCash+parts.cash};
  const token=createHash("sha256").update(JSON.stringify([session.id,change,settlement])).digest("hex");
  return {session,settlement,token};
}
export async function reviewPosSession(user:Actor,raw:unknown) {
  const id=sessionId(raw);
  return tx(async c=>{
    const stall=await posStall(user,c);
    await sessionLock(c,stall.id);
    return settlementFor(c,await requireSession(c,stall.id,user.id,id));
  });
}
export async function closePosSession(user:Actor,raw:unknown) {
  const x=raw as {id?:unknown; countedCash?:unknown; token?:unknown}|null, id=sessionId(x?.id), countedCash=sessionCash(x?.countedCash);
  const token=x?.token;
  posCheck(typeof token==="string" && /^[a-f0-9]{64}$/.test(token),"ابتدا خلاصهٔ تسویه را دریافت کنید");
  return tx(async c=>{
    const stall=await posStall(user,c);
    await sessionLock(c,stall.id);
    const previous=(await c.query<PosSession>(`SELECT ${sessionColumns} FROM stall_pos_sessions WHERE id=$1 AND stall_id=$2 AND closed_at IS NOT NULL`,[id,stall.id])).rows[0];
    if(previous) {
      posCheck(previous.closedBy===user.id && previous.settlement?.countedCash===countedCash,"این جلسه قبلاً بسته شده است");
      return nextNumber(stall.id,user.id,c);
    }
    const {settlement,token:current}=await settlementFor(c,await requireSession(c,stall.id,user.id,id));
    posCheck(current===token,"فروش یا دریافتی تغییر کرده است؛ خلاصهٔ صندوق را دوباره بگیرید");
    await c.query("UPDATE stall_pos_sessions SET closed_at=statement_timestamp(),closed_by=$2,settlement=$3 WHERE id=$1",
      [id,user.id,{...settlement,countedCash,difference:countedCash-settlement.expectedCash}]);
    return nextNumber(stall.id,user.id,c);
  });
}
export async function posNextNumber(user: Actor) {
  return nextNumber((await posStall(user)).id,user.id);
}
export async function posHome(user: Actor) {
  const stall = await posStall(user);
  const [dishes, prefs, sales, next] = await Promise.all([
    menu(stall.id), readPosSettings(stall.id),
    db.query("SELECT receipt->'lines' AS lines FROM stall_pos_sales WHERE stall_id=$1 AND NOT (receipt ? 'returned') ORDER BY created_at DESC LIMIT 300", [stall.id]),
    nextNumber(stall.id,user.id),
  ]);
  const counts: Record<string, number> = Object.create(null);
  for (const {lines} of sales.rows) for (const {id, qty} of lines) counts[id] = (counts[id] ?? 0) + qty;
  const settings = stationSettings(prefs);
  const ids = new Set(dishes.map(d => d.id));
  const pruneSlots = (slots?: PosSettings["allSlots"]) => slots?.map(id => id !== null && ids.has(id) ? id : null);
  return { stall: stall.name, operator: user.id, canManage: !cashier(user), canAdjust: !cashier(user) || !!(await membership(db,user))?.can_adjust, crossPayment: await crossPayment(db,stall.id), next, dishes, counts: { ...counts }, settings: { ...settings, allSlots: pruneSlots(settings.allSlots), allOrder: settings.allOrder?.filter(id => ids.has(id)), tabs: settings.tabs.map(t => ({ ...t, slots: pruneSlots(t.slots), dishes: t.dishes.filter(id => ids.has(id)) })) } };
}
export async function savePosSettings(user: Actor, raw: unknown) {
  owner(user);
  return tx(async c => {
    const stall = await posStall(user, c), dishes = await menu(stall.id, c);
    const settings = posSettings(raw, new Set(dishes.map(d => d.id)));
    await writePosSettings(c, stall.id, settings);
    return settings;
  });
}
type CashierEntry = {id:string; name:string; active:boolean; canAdjust:boolean};
export async function cashierOverview(user:Actor) {
  owner(user);
  const stall = await posStall(user);
  const [staff, report, enabled] = await Promise.all([
    db.query<CashierEntry>(`SELECT a.id,a.data->>'name' AS name,m.active,m.can_adjust AS "canAdjust"
      FROM stall_pos_cashiers m JOIN accounts a ON a.id=m.account_id WHERE m.stall_id=$1 ORDER BY a.data->>'name',a.id`,[stall.id]),
    db.query<{id:string;name:string;open:number;cash:number;card:number}>(`WITH shift AS (
      SELECT s.id,s.opened_by,s.closed_at FROM stall_pos_sessions s WHERE s.stall_id=$1 AND (s.business_day=${tehranDaySql} OR s.closed_at IS NULL OR EXISTS (
        SELECT 1 FROM stall_pos_receipts_payment p WHERE p.session_id=s.id AND (p.received_at AT TIME ZONE 'Asia/Tehran')::date=${tehranDaySql}))
    ) SELECT s.opened_by AS id,COALESCE(a.data->>'name',s.opened_by) AS name,
      count(*) FILTER (WHERE s.closed_at IS NULL)::float8 AS open,
      COALESCE(sum(p.cash),0)::float8 AS cash,COALESCE(sum(p.card),0)::float8 AS card
      FROM shift s LEFT JOIN accounts a ON a.id=s.opened_by LEFT JOIN LATERAL (
        SELECT sum(cash) AS cash,sum(card) AS card FROM stall_pos_receipts_payment WHERE session_id=s.id AND (received_at AT TIME ZONE 'Asia/Tehran')::date=${tehranDaySql}
      ) p ON true GROUP BY s.opened_by,a.data->>'name' ORDER BY name,id`,[stall.id]),
    crossPayment(db,stall.id),
  ]);
  return {staff:staff.rows,report:report.rows,enabled};
}
export async function saveCrossPayment(user:Actor,raw:unknown) {
  owner(user);
  posCheck(typeof raw === "boolean","وضعیت تنظیم نامعتبر است");
  return tx(async c=>{
    const stall=await posStall(user,c);
    await sessionLock(c,stall.id);
    await writeCrossPayment(c,stall.id,raw);
    return raw;
  });
}
const cashierIdPattern = new RegExp(`^${cashierPrefix}${cashierUsernamePattern}$`);
export async function disableCashier(user: Actor, id: unknown) {
  owner(user);
  posCheck(typeof id === "string" && cashierIdPattern.test(id), "نام کاربری معتبر نیست");
  return tx(async c => {
    const stall = await posStall(user,c);
    const member = (await c.query("SELECT account_id FROM stall_pos_cashiers WHERE account_id=$1 AND stall_id=$2 FOR UPDATE", [id,stall.id])).rows[0];
    posCheck(member, "صندوقدار در این غرفه یافت نشد");
    await sessionLock(c,stall.id);
    posCheck(!await activeSession(c,stall.id,id), "ابتدا شیفت باز این صندوقدار را تسویه کنید");
    await c.query("UPDATE stall_pos_cashiers SET active=false WHERE account_id=$1 AND stall_id=$2", [id,stall.id]);
    await c.query("DELETE FROM sessions WHERE actor=$1", [id]);
    return {id};
  });
}
export async function saveCashier(user:Actor,raw:unknown) {
  owner(user);
  const x=raw as Record<string,unknown>|null;
  const id=typeof x?.id === "string" ? x.id.trim().toLowerCase() : "";
  const name=typeof x?.name === "string" ? x.name.trim() : "";
  const password=x?.password;
  const active=x?.active, canAdjust=x?.canAdjust, mode=x?.mode;
  posCheck(mode===undefined || mode==="create" || mode==="edit", "نوع عملیات نامعتبر است");
  posCheck(cashierIdPattern.test(id),"نام کاربری باید با pos- شروع شود و از حروف انگلیسی کوچک، عدد، نقطه، خط تیره یا زیرخط تشکیل شود");
  posCheck(name.length>=3 && name.length<=80 && typeof active==="boolean" && typeof canAdjust==="boolean","اطلاعات صندوقدار نامعتبر است");
  posCheck(password===undefined || (typeof password==="string" && password.length>=cashierPasswordMin && password.length<=128),"گذرواژه باید ۱۲ تا ۱۲۸ نویسه باشد");
  let credential:string|undefined;
  if(typeof password==="string"){
    const salt=randomBytes(16).toString("hex");
    const key=await new Promise<Buffer>((resolve,reject)=>scrypt(password,salt,64,(error,key)=>error?reject(error):resolve(key)));
    credential=`${salt}:${key.toString("hex")}`;
  }
  return tx(async c=>{
    const stall=await posStall(user,c);
    const member=(await c.query<{stall_id:string}>("SELECT stall_id FROM stall_pos_cashiers WHERE account_id=$1 FOR UPDATE",[id])).rows[0];
    posCheck(!member || member.stall_id===stall.id,"این نام کاربری در دسترس نیست");
    posCheck(mode!=="create" || !member,"این نام کاربری در دسترس نیست");
    posCheck(mode!=="edit" || member,"صندوقدار در این غرفه یافت نشد");
    if(member){
      await sessionLock(c,stall.id);
      posCheck(active || !await activeSession(c,stall.id,id),"ابتدا شیفت باز این صندوقدار را تسویه کنید");
      await c.query("UPDATE stall_pos_cashiers SET active=$2,can_adjust=$3 WHERE account_id=$1",[id,active,canAdjust]);
      await c.query(`UPDATE accounts SET data=jsonb_set(data,'{name}',to_jsonb($2::text)),password_hash=COALESCE($3,password_hash) WHERE id=$1`,[id,name,credential??null]);
      if(!active || credential) await c.query("DELETE FROM sessions WHERE actor=$1",[id]);
    } else {
      posCheck(credential && active,"برای ایجاد حساب فعال، گذرواژه لازم است");
      const insert=await c.query("INSERT INTO accounts(id,data,password_hash) VALUES($1,$2,$3) ON CONFLICT(id) DO NOTHING RETURNING id",[id,{id,name,role:"pos-cashier"},credential]);
      posCheck(insert.rows.length,"این نام کاربری در دسترس نیست");
      await c.query("INSERT INTO stall_pos_cashiers(account_id,stall_id,active,can_adjust) VALUES($1,$2,$3,$4)",[id,stall.id,active,canAdjust]);
    }
    return {id,name,active,canAdjust};
  });
}
const paid = `LEFT JOIN LATERAL (
  SELECT COALESCE(sum(pmt.cash),0)::bigint AS cash, COALESCE(sum(pmt.card),0)::bigint AS card,
    COALESCE(jsonb_agg(jsonb_build_object('id',pmt.operator,'name',COALESCE(a.data->>'name',pmt.operator),'cash',pmt.cash,'card',pmt.card) ORDER BY pmt.received_at,pmt.request_key),'[]'::jsonb) AS payments
  FROM stall_pos_receipts_payment pmt LEFT JOIN accounts a ON a.id=pmt.operator WHERE pmt.sale_id=s.id
) p ON true`;
const receiptColumns = `s.receipt,s.business_day::text AS day,s.daily_number AS number,s.session_id,p.cash,p.card,p.payments`;
type ReceiptRow = { receipt: PosReceipt & {editDigest?:string}; day: string; number: number; session_id:string|null; cash: string; card: string; payments:NonNullable<PosReceipt["payments"]> };
function receiptFrom(r: ReceiptRow): PosReceipt {
  const {editDigest: _digest,...receipt} = r.receipt;
  return { ...receipt, businessDay:r.day, number:r.number, ...(r.session_id?{sessionId:r.session_id}:{}), cash:Number(r.cash), card:Number(r.card), payments:r.payments };
}
async function loadReceipt(c: Query, id: string) {
  const {rows} = await c.query<ReceiptRow>(`SELECT ${receiptColumns} FROM stall_pos_sales s ${paid} WHERE s.id=$1`, [id]);
  return receiptFrom(rows[0]);
}
type StoredPosAddress = PosAddress & {deletedAt?:string};
type StoredPosAddressRow = Omit<StoredPosAddress,"deletedAt"> & {deletedAt:Date|null};
async function posAddresses(c:Query, stall:string, customer:string, mobile:string):Promise<StoredPosAddress[]> {
  const stored = await c.query<StoredPosAddressRow>(`SELECT id, label, zone, address, delivery_note AS "deliveryNote", preferred, deleted_at AS "deletedAt"
    FROM stall_pos_customer_addresses WHERE customer_id=$1 ORDER BY position, id`, [customer]);
  if(stored.rows.length)
    return stored.rows.map(({deletedAt,...row})=>({...row, ...(deletedAt?{deletedAt:new Date(deletedAt).toISOString()}:{})}));
  // Until the first address mutation, show distinct delivery destinations from existing receipts.
  const {rows}=await c.query<{id:string; zone:string; address:string; note:string}>(`SELECT id, zone, address, note FROM (
    SELECT DISTINCT ON (zone,address,note) * FROM (
      SELECT id, created_at, btrim(receipt->>'zone') AS zone, btrim(receipt->>'address') AS address,
        btrim(COALESCE(receipt->>'deliveryNote','')) AS note
      FROM stall_pos_sales WHERE stall_id=$1 AND NOT (receipt ? 'returned') AND receipt->>'fulfillment'='delivery'
        AND (customer_id=$2 OR (customer_id IS NULL AND receipt->>'phone'=$3))
    ) source WHERE char_length(zone) BETWEEN 1 AND 45 AND char_length(address) BETWEEN 6 AND 180 AND char_length(note)<=100
    ORDER BY zone,address,note,created_at DESC,id DESC
  ) unique_addresses ORDER BY created_at DESC,id DESC LIMIT 20`,[stall,customer,mobile]);
  return rows.map(({id,zone,address,note},i)=>({id,label:i===0?"آخرین نشانی ثبت‌شده":`نشانی ${i+1}`,zone,address,deliveryNote:note,preferred:i===0}));
}
async function savePosAddresses(c:Query, customer:string, rows:StoredPosAddress[]) {
  await c.query("DELETE FROM stall_pos_customer_addresses WHERE customer_id=$1", [customer]);
  for (const [position, row] of rows.entries()) {
    await c.query(`INSERT INTO stall_pos_customer_addresses(customer_id, id, position, label, zone, address, delivery_note, preferred, deleted_at)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [customer, row.id, position, row.label, row.zone, row.address, row.deliveryNote, row.preferred, row.deletedAt ?? null]);
  }
}
function visiblePosAddresses(rows:StoredPosAddress[]):PosAddress[] {
  return rows.flatMap(({deletedAt,...row})=>deletedAt?[]:[row]);
}
export async function updatePosAddress(user:Actor, raw:unknown):Promise<PosAddress[]> {
  const x=raw as {mobile?:unknown; op?:unknown; id?:unknown; label?:unknown; zone?:unknown; address?:unknown; deliveryNote?:unknown}|null;
  const mobile=posLookupMobile(x?.mobile), op=x?.op, id=x?.id;
  posCheck(op==="add" || op==="edit" || op==="delete", "عملیات نشانی نامعتبر است");
  if(op!=="add")posCheck(typeof id==="string"&&posKey.test(id),"شناسهٔ نشانی نامعتبر است");
  const field=(v:unknown,min:number,max:number)=>{
    const s=typeof v==="string"?v.trim():"";
    posCheck(s.length>=min&&s.length<=max,"عنوان، محدوده و آدرس نشانی را بررسی کنید");
    return s;
  };
  const patch=op==="delete"?null:{label:field(x?.label,1,40),zone:field(x?.zone,1,45),address:field(x?.address,6,180),deliveryNote:field(x?.deliveryNote,0,100)};
  return tx(async c=>{
    const stall=await posStall(user,c);
    const {rows:[customer]}=await c.query<{id:string}>("SELECT id FROM stall_pos_customers WHERE stall_id=$1 AND mobile=$2 FOR UPDATE",[stall.id,mobile]);
    posCheck(customer,"اشتراک مشتری یافت نشد");
    const rows=await posAddresses(c,stall.id,customer.id,mobile), active=visiblePosAddresses(rows);
    if(op==="add"&&patch){
      posCheck(active.length<20,"حداکثر ۲۰ نشانی فعال می‌توان ثبت کرد");
      rows.push({id:randomUUID(),...patch,preferred:active.length===0});
    }else{
      const i=rows.findIndex(row=>row.id===id&&!row.deletedAt);
      posCheck(i>=0,"نشانی فعال یافت نشد؛ اشتراک را دوباره بررسی کنید");
      rows[i]=patch?{...rows[i],...patch}:{...rows[i],deletedAt:new Date().toISOString()};
    }
    await savePosAddresses(c,customer.id,rows);
    return visiblePosAddresses(rows);
  });
}
export async function lookupPosCustomer(user: Actor, raw: unknown): Promise<PosCustomer | null> {
  const mobile = posLookupMobile(raw), stall = await posStall(user);
  const {rows} = await db.query(`SELECT c.id, c.full_name, COALESCE((SELECT sum(s.total-p.cash-p.card)
     FROM stall_pos_sales s ${paid} WHERE s.stall_id=$2 AND NOT (s.receipt ? 'returned') AND (s.customer_id=c.id OR
       (s.customer_id IS NULL AND s.receipt->>'fulfillment'='delivery' AND s.receipt->>'phone'=$1))),0) AS outstanding
     FROM stall_pos_customers c WHERE c.mobile=$1 AND c.stall_id=$2`, [mobile,stall.id]);
  const row=rows[0];
  return row ? { name:row.full_name, outstanding:Number(row.outstanding), addresses:visiblePosAddresses(await posAddresses(db,stall.id,row.id,mobile)) } : null;
}
export async function searchPosCustomers(user: Actor, raw: unknown): Promise<PosCustomerMatch[]> {
  const query = typeof raw === "string" ? posDigits(raw.trim()).replace(/ي/g,"ی").replace(/ك/g,"ک").toLowerCase() : "";
  posCheck(query.length >= 2 && query.length <= 100, "برای جست‌وجو ۲ تا ۱۰۰ نویسه وارد کنید");
  const stall = await posStall(user);
  const normalize = (expr:string) => `lower(translate(${expr},'يكى۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩','یکی01234567890123456789'))`;
  const {rows} = await db.query<PosCustomerMatch>(`SELECT c.mobile,c.full_name AS name,COALESCE(hit.address,'') AS address
    FROM stall_pos_customers c
    LEFT JOIN LATERAL (
      SELECT a.address FROM (
        SELECT concat_ws('، ',saved.zone,saved.address) AS address,
          concat_ws(' ',saved.label,saved.zone,saved.address) AS haystack, saved.position::bigint AS rank
        FROM stall_pos_customer_addresses saved
        WHERE saved.customer_id=c.id AND saved.deleted_at IS NULL
        UNION ALL
        SELECT concat_ws('، ',x.zone,x.address),concat_ws(' ',x.zone,x.address),x.rank FROM (
          SELECT btrim(s.receipt->>'zone') AS zone,btrim(s.receipt->>'address') AS address,
            row_number() OVER (ORDER BY s.created_at DESC,s.id DESC) AS rank
          FROM stall_pos_sales s
          WHERE NOT EXISTS (SELECT 1 FROM stall_pos_customer_addresses book WHERE book.customer_id=c.id)
            AND s.stall_id=c.stall_id
            AND NOT (s.receipt ? 'returned') AND s.receipt->>'fulfillment'='delivery'
            AND (s.customer_id=c.id OR (s.customer_id IS NULL AND s.receipt->>'phone'=c.mobile))
            AND char_length(btrim(s.receipt->>'zone')) BETWEEN 1 AND 45
            AND char_length(btrim(s.receipt->>'address')) BETWEEN 6 AND 180
            AND char_length(btrim(COALESCE(s.receipt->>'deliveryNote','')))<=100
          ORDER BY s.created_at DESC,s.id DESC
        ) x
      ) a WHERE strpos(${normalize('a.haystack')},$2)>0 ORDER BY a.rank LIMIT 1
    ) hit ON true
    WHERE c.stall_id=$1 AND (strpos(${normalize('c.full_name')},$2)>0 OR strpos(c.mobile,$2)>0 OR hit.address IS NOT NULL)
    ORDER BY (c.mobile=$2) DESC,c.full_name,c.mobile LIMIT 15`, [stall.id,query.replace(/ى/g,"ی")]);
  return rows;
}
export async function savePosSale(user: Actor, raw: unknown) {
  const input = posInput(raw), fields=raw as {sessionId?:unknown;addressId?:unknown}, expectedSession=sessionId(fields.sessionId);
  const {addressId}=fields;
  posCheck(addressId===undefined||(input.fulfillment==="delivery"&&typeof addressId==="string"&&posKey.test(addressId)),"شناسهٔ مقصد نامعتبر است");
  const digest = createHash("sha256").update(JSON.stringify({input,expectedSession,addressId})).digest("hex");
  return tx(async c => {
    const stall = await posStall(user, c);
    await c.query("SELECT pg_advisory_xact_lock(hashtext('stall-pos-sale'),hashtext($1))", [input.key]);
    const old = (await c.query("SELECT stall_id,digest,receipt->>'operator' AS operator FROM stall_pos_sales WHERE id=$1", [input.key])).rows[0];
    if (old) {
      posCheck(old.stall_id === stall.id && old.digest === digest && old.operator === user.id, "این کلید قبلاً برای فیش دیگری استفاده شده است");
      return loadReceipt(c, input.key);
    }
    await sessionLock(c,stall.id);
    const session=await requireSession(c,stall.id,user.id,expectedSession);
    const created = new Date().toISOString(), day=session.day;
    const { number } = (await c.query("SELECT COALESCE(max(daily_number),0)+1 AS number FROM stall_pos_sales WHERE session_id=$1", [session.id])).rows[0];
    posCheck(number <= 9999, "ظرفیت شمارهٔ فیش این جلسه تکمیل شده است");
    const prefs = await readPosSettings(stall.id, c);
    const station = stationSettings(prefs);
    posCheck(!posRequiresMobile(input.fulfillment, station) || input.phone, "شمارهٔ موبایل معتبر برای این نوع سفارش الزامی است");
    const vatRate = station.vatRate ?? 0;
    let receipt = buildPosReceipt(input, await menu(stall.id, c), { operator:user.id, created, code:`P-${input.key.replace(/-/g, "").toUpperCase()}`, businessDay:day, number }, vatRate);
    let customerId: string | null = null;
    if (input.fulfillment === "delivery") {
      await c.query("INSERT INTO stall_pos_customers(id,stall_id,mobile,full_name) VALUES($1,$2,$3,$4) ON CONFLICT(stall_id,mobile) DO NOTHING", [randomUUID(),stall.id,input.phone,input.customerName]);
      const customer = (await c.query("SELECT id,full_name FROM stall_pos_customers WHERE stall_id=$1 AND mobile=$2 FOR SHARE", [stall.id,input.phone])).rows[0];
      customerId = customer.id;
      if(addressId!==undefined){
        const row=visiblePosAddresses(await posAddresses(c,stall.id,customer.id,input.phone)).find(a=>a.id===addressId);
        posCheck(row&&row.address===input.address&&row.zone===input.zone&&row.deliveryNote===input.deliveryNote,"نشانی تغییر کرده است؛ شماره را دوباره وارد و مقصد را بررسی کنید");
      }
      receipt = { ...receipt, customerName:customer.full_name };
    }
    await c.query(`INSERT INTO stall_pos_sales(id,stall_id,business_day,daily_number,code,customer_id,created_at,total,digest,receipt,session_id)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [input.key,stall.id,day,number,receipt.code,customerId,created,receipt.total,digest,receipt,session.id]);
    if (receipt.cash + receipt.card > 0) {
      await c.query("INSERT INTO stall_pos_receipts_payment(sale_id,request_key,cash,card,operator,received_at,session_id) VALUES($1,$1,$2,$3,$4,$5,$6)", [input.key,receipt.cash,receipt.card,user.id,created,session.id]);
    }
    return {...receipt,sessionId:session.id};
  });
}
async function lockSale(c: Query, stall: string, code: string) {
  const sale = (await c.query<{id:string;receipt:PosReceipt;session_id:string|null}>("SELECT id,receipt,session_id FROM stall_pos_sales WHERE stall_id=$1 AND code=$2 FOR UPDATE", [stall,code])).rows[0];
  posCheck(sale, "فیش یافت نشد");
  return sale;
}
export async function editPosSale(user: Actor, raw: unknown) {
  const x = raw as {code?:unknown; revision?:unknown; input?:unknown} | null;
  const code = posReceiptCode(x?.code), revision = posRevision(x?.revision), input = posInput(x?.input);
  const digest = createHash("sha256").update(JSON.stringify({revision,input,user:user.id})).digest("hex");
  return tx(async c => {
    const stall = await posStall(user,c);
    await sessionLock(c,stall.id);
    const sale = await lockSale(c,stall.id,code);
    await mayAdjust(c,user,sale.receipt);
    posCheck(!sale.receipt.returned,"فیش مرجوع قابل ویرایش نیست");
    if (sale.receipt.revision === input.key) {
      const same = (await c.query("SELECT receipt->>'editDigest' AS digest FROM stall_pos_sales WHERE id=$1",[sale.id])).rows[0];
      posCheck(same.digest === digest,"کلید اصلاح قبلاً استفاده شده است");
      return loadReceipt(c,sale.id);
    }
    posCheck((sale.receipt.revision ?? "") === revision,"فیش تغییر کرده است؛ از تاریخچه دوباره آن را باز کنید");
    const session=await requireSession(c,stall.id,user.id);
    posCheck(!sale.session_id || sale.session_id===session.id,"ویرایش مالی فیش جلسهٔ بسته مجاز نیست");
    const old = await loadReceipt(c,sale.id);
    posCheck(input.cash >= old.cash && input.card >= old.card,"دریافت قبلی قابل کاهش یا جابه‌جایی نیست؛ فیش را دوباره بررسی کنید");
    const dishes = await menu(stall.id,c);
    const catalog = new Map(dishes.map(d=>[d.id,d]));
    const oldLines = new Map(old.lines.map(l=>[l.id,l]));
    const editMenu = input.lines.flatMap<Pick<PosReceipt["lines"][number], "id"|"title"|"price"> & {available:boolean}>(l=>{
      const existing=oldLines.get(l.id), dish=catalog.get(l.id);
      return existing ? [{...existing,available:!!dish?.available || l.qty<=existing.qty}] : dish ? [dish] : [];
    });
    const prefs = await readPosSettings(stall.id, c);
    const station = stationSettings(prefs);
    posCheck(!posRequiresMobile(input.fulfillment, station) || input.phone, "شمارهٔ موبایل معتبر برای این نوع سفارش الزامی است");
    const vatRate = receiptVatRate(old) || (station.vatRate ?? 0);
    const receipt = buildPosReceipt(input,editMenu,{operator:old.operator,created:old.created,code:old.code,number:old.number,businessDay:old.businessDay},vatRate);
    const at = new Date().toISOString();
    let customerId: string | null = null;
    if (input.fulfillment === "delivery") {
      await c.query("INSERT INTO stall_pos_customers(id,stall_id,mobile,full_name) VALUES($1,$2,$3,$4) ON CONFLICT(stall_id,mobile) DO NOTHING", [randomUUID(),stall.id,input.phone,input.customerName]);
      customerId = (await c.query("SELECT id FROM stall_pos_customers WHERE stall_id=$1 AND mobile=$2",[stall.id,input.phone])).rows[0].id;
    }
    const updated: PosReceipt = {...receipt,...(old.sessionId?{sessionId:old.sessionId}:{}),revision:input.key,edit:{at,by:user.id}};
    if (input.cash > old.cash || input.card > old.card) {
      await c.query("INSERT INTO stall_pos_receipts_payment(sale_id,request_key,cash,card,operator,session_id) VALUES($1,$2,$3,$4,$5,$6)", [sale.id,input.key,input.cash-old.cash,input.card-old.card,user.id,session.id]);
    }
    await c.query("UPDATE stall_pos_sales SET total=$2,customer_id=$3,receipt=$4 WHERE id=$1",[sale.id,updated.total,customerId,{...updated,editDigest:digest}]);
    return updated;
  });
}
export async function returnPosSale(user: Actor, raw: unknown) {
  const x = raw as {code?:unknown;revision?:unknown} | null;
  const code = posReceiptCode(x?.code), revision = posRevision(x?.revision);
  return tx(async c => {
    const stall = await posStall(user,c);
    await sessionLock(c,stall.id);
    const sale = await lockSale(c,stall.id,code);
    await mayAdjust(c,user,sale.receipt);
    if (!sale.receipt.returned) {
      const external = await c.query("SELECT 1 FROM stall_pos_receipts_payment WHERE sale_id=$1 AND operator<>$2 LIMIT 1",[sale.id,user.id]);
      posCheck(!external.rows.length,"مرجوعی فیش با دریافت صندوقدار دیگر از این مسیر مجاز نیست");
      const session=await requireSession(c,stall.id,user.id);
      posCheck(!sale.session_id || sale.session_id===session.id,"مرجوع کردن فیش جلسهٔ بسته از صندوق مجاز نیست");
      posCheck((sale.receipt.revision ?? "") === revision,"فیش تغییر کرده است؛ دوباره آن را باز کنید");
      const flags = {returned:{at:new Date().toISOString(),by:user.id}};
      await c.query("UPDATE stall_pos_sales SET receipt=receipt || $2::jsonb WHERE id=$1",[sale.id,JSON.stringify(flags)]);
    }
    return loadReceipt(c,sale.id);
  });
}
export async function updatePosDelivery(user: Actor, raw: unknown) {
  const x = raw as Record<string,unknown> | null;
  const code = x?.code;
  posCheck(typeof code === "string" && /^P-(?:[A-F0-9]{16}|[A-F0-9]{32})$/.test(code), "شناسهٔ فیش نامعتبر است");
  function field(key:string,min:number,max:number) {
    const value = typeof x?.[key] === "string" ? String(x[key]).trim() : "";
    posCheck(value.length >= min && value.length <= max, "اطلاعات مشترک و ارسال را بررسی کنید");
    return value;
  }
  const changes={customerName:field("customerName",3,100),zone:field("zone",1,45),address:field("address",6,180),deliveryNote:field("deliveryNote",0,100)};
  return tx(async c=>{
    const stall=await posStall(user,c);
    const sale=await lockSale(c,stall.id,code);
    await mayAdjust(c,user,sale.receipt);
    posCheck(sale.receipt.fulfillment === "delivery" && !sale.receipt.returned,"فیش ارسالیِ قابل ویرایش یافت نشد");
    posCheck((sale.receipt.revision ?? "") === posRevision(x?.revision ?? ""),"فیش تغییر کرده است؛ دوباره آن را باز کنید");
    await c.query("UPDATE stall_pos_sales SET receipt=receipt || $2::jsonb WHERE id=$1",[sale.id,JSON.stringify({...changes,revision:randomUUID(),edit:{at:new Date().toISOString(),by:user.id}})]);
    return loadReceipt(c,sale.id);
  });
}
export async function receivePosPayment(user: Actor, raw: unknown) {
  const {code,key,method,amount} = posPayment(raw), expectedSession=sessionId((raw as {sessionId?:unknown}).sessionId);
  return tx(async c => {
    const stall = await posStall(user,c);
    await sessionLock(c,stall.id);
    const sale = (await c.query("SELECT id FROM stall_pos_sales WHERE stall_id=$1 AND code=$2 FOR UPDATE", [stall.id,code])).rows[0];
    posCheck(sale && sale.id !== key, "فیش یا کلید دریافت معتبر نیست");
    const cash = method === "cash" ? amount : 0, card = method === "card" ? amount : 0;
    const prior = (await c.query("SELECT cash,card,operator FROM stall_pos_receipts_payment WHERE sale_id=$1 AND request_key=$2", [sale.id,key])).rows[0];
    const current = await loadReceipt(c,sale.id);
    if (prior) {
      posCheck(Number(prior.cash) === cash && Number(prior.card) === card && prior.operator === user.id, "کلید دریافت قبلاً استفاده شده است");
      return current;
    }
    posCheck(current.operator===user.id || await crossPayment(c,stall.id), "دریافت وجه فیش صندوقدار دیگر برای این غرفه فعال نیست");
    posCheck(!current.returned && current.fulfillment === "delivery" && amount <= current.total-current.cash-current.card, "مبلغ دریافت بیش از ماندهٔ پرداخت‌نشده است یا فیش قابل دریافت نیست");
    const session=await requireSession(c,stall.id,user.id,expectedSession);
    await c.query("INSERT INTO stall_pos_receipts_payment(sale_id,request_key,cash,card,operator,session_id) VALUES($1,$2,$3,$4,$5,$6)", [sale.id,key,cash,card,user.id,session.id]);
    return loadReceipt(c,sale.id);
  });
}
export async function browsePosReceipt(user: Actor, raw: unknown): Promise<PosBrowse | null> {
  const x = raw as { move?: unknown; code?: unknown } | null;
  const move = x?.move;
  posCheck(move === "first" || move === "previous" || move === "next" || move === "last" || move === "exact", "جهت مرور فیش نامعتبر است");
  const relative = move === "previous" || move === "next", exact = move === "exact";
  const code = relative || exact ? posReceiptCode(x?.code) : null;
  const stall = await posStall(user);
  const scope=await receiptScope(db,user,stall.id);
  const order = move === "first" || move === "next" ? "ASC" : "DESC";
  const comparison = move === "previous" ? "<" : ">";
  const { rows } = await db.query<ReceiptRow & {older: boolean; newer: boolean}>(`SELECT ${receiptColumns},
    EXISTS (SELECT 1 FROM stall_pos_sales t WHERE t.stall_id=s.stall_id AND ${visible("t","$2","$3")} AND (t.created_at,t.id)<(s.created_at,s.id)) AS older,
    EXISTS (SELECT 1 FROM stall_pos_sales t WHERE t.stall_id=s.stall_id AND ${visible("t","$2","$3")} AND (t.created_at,t.id)>(s.created_at,s.id)) AS newer
    FROM stall_pos_sales s ${paid} WHERE s.stall_id=$1 AND ${visible("s","$2","$3")}
    ${relative ? `AND (s.created_at,s.id) ${comparison} (SELECT a.created_at,a.id FROM stall_pos_sales a WHERE a.stall_id=$1 AND a.code=$4 AND ${visible("a","$2","$3")})` : exact ? "AND s.code=$4" : ""}
    ORDER BY s.created_at ${order},s.id ${order} LIMIT 1`, code ? [stall.id,user.id,scope,code] : [stall.id,user.id,scope]);
  const row = rows[0];
  return row ? { receipt: receiptFrom(row), older: row.older, newer: row.newer } : null;
}

export async function posHistory(user: Actor, raw: unknown) {
  const stall = await posStall(user);
  const x = raw as { query?: unknown; mode?: unknown; page?: unknown } | null;
  posCheck(x && typeof x.query === "string" && x.query.length <= 45 && ["", "counter", "phone"].includes(String(x.mode)) && typeof x.page === "number" && Number.isInteger(x.page) && x.page >= 0 && x.page <= 10000, "فیلتر نامعتبر است");
  const scope=await receiptScope(db,user,stall.id);
  const size = 5, q = posDigits(x.query.trim()).toLowerCase();
  const number = /^\d{1,4}$/.test(q) ? Number(q) : null;
  const {rows} = await db.query<ReceiptRow>(`SELECT ${receiptColumns} FROM stall_pos_sales s ${paid} WHERE s.stall_id=$1
    AND ${visible("s","$7","$8")} AND ($2='' OR s.receipt->>'mode'=$2)
    AND ($3='' OR ($4::int IS NOT NULL AND s.daily_number=$4)
      OR ($4::int IS NULL AND (strpos(lower(s.code),$3)>0 OR strpos(s.receipt->>'phone',$3)>0 OR s.business_day::text=$3)))
    ORDER BY s.created_at DESC,s.id DESC LIMIT $5 OFFSET $6`, [stall.id, x.mode, q, number, size + 1, x.page * size,user.id,scope]);
  return { rows: rows.slice(0, size).map(receiptFrom), more: rows.length > size && x.page < 10000 };
}
