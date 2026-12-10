export const patches = {
  'domain/types.ts': [
    ['export type Order = {\n', 'export type Order = {\n  trackingCode?: string;\n'],
  ],
  'db/001.sql': [
    ['CREATE TABLE IF NOT EXISTS accounts(', `-- Keep legacy orders unchanged; uniqueness applies to issued tracking codes only.
CREATE UNIQUE INDEX IF NOT EXISTS orders_phone_tracking_code_uidx
  ON orders (phone, (data->>'trackingCode')) WHERE data->>'trackingCode' IS NOT NULL;
CREATE TABLE IF NOT EXISTS accounts(`],
  ],
  'server/orders.ts': [
    ['import { randomBytes, randomUUID } from "node:crypto";', 'import { randomBytes, randomInt, randomUUID } from "node:crypto";\nimport { chooseTrackingCode, isTrackingCode } from "../domain/tracking-code";'],
    ['Promise<{ code: string }> {', 'Promise<{ code: string; trackingCode?: string }> {'],
    ['return { code: existing.code };', 'return { code: existing.code, trackingCode: existing.trackingCode };'],
    ['    await client.query("INSERT INTO orders VALUES($1,$2,$3,$4,$5,1,$6)", [', `    // Namespace the lock and serialize issuance for this phone across checkouts.
    await client.query("SELECT pg_advisory_xact_lock(5124072, hashtext($1))", [phone]);
    const assigned = await client.query<{ code: string }>(
      "SELECT data->>'trackingCode' AS code FROM orders WHERE phone=$1 AND data->>'trackingCode' IS NOT NULL",
      [phone],
    );
    const trackingCode = chooseTrackingCode(assigned.rows.map(({ code }) => code), randomInt);
    insist(trackingCode, "ظرفیت کد پیگیری این حساب تکمیل شده است؛ با پشتیبانی تماس بگیرید");
    order.trackingCode = trackingCode;
    await client.query("INSERT INTO orders VALUES($1,$2,$3,$4,$5,1,$6)", [`],
    ['return { code: order.code };', 'return { code: order.code, trackingCode };'],
    ['export async function list(user: Actor): Promise<ReturnType<typeof view>[]> {\n  if (central()) return remoteCustomer(user, "orders", {});', `export async function list(user: Actor, trackingCode?: unknown): Promise<ReturnType<typeof view>[]> {
  if (trackingCode !== undefined) {
    insist(user.role === "customer" && user.phone && isTrackingCode(trackingCode), "کد پیگیری معتبر نیست");
    if (central()) return remoteCustomer(user, "orders", { trackingCode });
    const result = await db.query(
      "SELECT data FROM orders WHERE phone=$1 AND data->>'trackingCode' IS NOT NULL AND data->>'trackingCode'=$2",
      [user.phone, trackingCode],
    );
    return result.rows.map((row) => view(row.data, user));
  }
  if (central()) return remoteCustomer(user, "orders", {});`],
  ],
  'app/api/[action]/route.ts': [
    ['else if (action === "orders") result = await list(user);', 'else if (action === "orders") result = await list(user, body?.trackingCode);'],
  ],
  'app/api/node/request/route.ts': [
    ['if (operation === "orders") return Response.json(await list(user));', 'if (operation === "orders") return Response.json(await list(user, body?.trackingCode));'],
  ],
  'components/tracking/TrackingForm.tsx': [
    ['import { number, post } from "../shared/client";', 'import { number, post } from "../shared/client";\nimport { isTrackingCode, normalizeTrackingDigits } from "../../domain/tracking-code";\nimport styles from "./TrackingLookup.module.css";'],
    ['<h2>سفارش <bdi dir="ltr">{order.code}</bdi></h2>', `<h2>{order.trackingCode ? <>کد پیگیری <bdi dir="ltr" className={styles.badge}>{order.trackingCode}</bdi></> : <>سفارش <bdi dir="ltr">{order.code}</bdi></>}</h2>`],
    ['          <summary>جزئیات سفارش</summary>\n', '          <summary>جزئیات سفارش</summary>\n          {order.trackingCode && <p>شمارهٔ کامل فاکتور: <bdi dir="ltr">{order.code}</bdi></p>}\n'],
    ['  const [offline, setOffline] = useState(false);', `  const [trackingCode, setTrackingCode] = useState("");
  const [lookup, setLookup] = useState<{ code: string; orders: DisplayOrder[]; error?: boolean }>();
  const [lookupRetry, setLookupRetry] = useState(0);
  const [offline, setOffline] = useState(false);`],
    ['  useEffect(() => {\n    const timer = setInterval(() => void refresh(), 6000);\n    return () => clearInterval(timer);\n  }, [refresh]);\n  const visible = orders.filter((order) => order.code.toUpperCase().includes(filter.trim().toUpperCase()));', `  useEffect(() => {
    if (trackingCode) return;
    const timer = setInterval(() => void refresh(), 6000);
    return () => clearInterval(timer);
  }, [refresh, trackingCode]);
  useEffect(() => {
    if (!isTrackingCode(trackingCode)) return;
    let active = true;
    let busy = false;
    async function find() {
      if (busy) return;
      busy = true;
      try {
        const matches = await post<DisplayOrder[]>("orders", { trackingCode });
        if (active) setLookup({ code: trackingCode, orders: matches });
      } catch {
        if (active) setLookup({ code: trackingCode, orders: [], error: true });
      } finally {
        busy = false;
      }
    }
    const start = setTimeout(() => void find(), 250);
    const timer = setInterval(() => void find(), 6000);
    return () => {
      active = false;
      clearTimeout(start);
      clearInterval(timer);
    };
  }, [trackingCode, lookupRetry]);
  const visible = trackingCode ? (lookup?.code === trackingCode ? lookup.orders : []) :
    orders.filter((order) => order.code.toUpperCase().includes(normalizeTrackingDigits(filter).trim().toUpperCase()));
  const searchMessage = !trackingCode ? "" : !isTrackingCode(trackingCode) ? "هر چهار رقم را وارد کنید." :
    lookup?.code !== trackingCode ? "در حال جست‌وجو…" : lookup.error ? "جست‌وجو انجام نشد؛ اتصال را بررسی کنید." :
      !visible.length ? "سفارشی با این کد در حساب شما پیدا نشد." : "";
  async function refreshVisible() {
    if (isTrackingCode(trackingCode)) setLookupRetry((value) => value + 1);
    else await refresh();
  }`],
    ['      <input type="search" aria-label="جستجوی شماره سفارش" placeholder="جستجوی شماره سفارش" value={filter} onChange={(event) => setFilter(event.target.value)} />', `      <div className={styles.search}>
        <label htmlFor="short-tracking-code">کد ۴ رقمی پیگیری</label>
        <input id="short-tracking-code" className={styles.short} type="text" inputMode="numeric"
          dir="ltr" autoComplete="off" placeholder="0000" value={trackingCode}
          aria-describedby="short-tracking-help"
          onChange={(event) => {
            const next = normalizeTrackingDigits(event.target.value).replace(/[^0-9]/g, "").slice(0, 4);
            if (next !== trackingCode) setLookup(undefined);
            setTrackingCode(next);
            if (next) setFilter("");
          }} />
        <p id="short-tracking-help">کد روی رسید را وارد کنید. فقط سفارش‌های حساب شما جست‌وجو می‌شوند.</p>
        <details>
          <summary>جست‌وجو با شمارهٔ کامل فاکتور</summary>
          <input type="search" dir="ltr" aria-label="شمارهٔ کامل فاکتور" value={filter}
            onChange={(event) => { setTrackingCode(""); setLookup(undefined); setFilter(event.target.value); }} />
        </details>
        {searchMessage && <p role="status">{searchMessage}</p>}
      </div>`],
    ['{offline && <p role="status">', '{!trackingCode && offline && <p role="status">'],
    ['gateway={gateway} refresh={refresh} />)', 'gateway={gateway} refresh={refreshVisible} />)'],
    ['{!visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}', '{!trackingCode && !visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}'],
  ],
};

// Applied only where the installed kiosk checkout already has a receipt.
export const kioskPatches = [
  ['useState<{code: string; method: Payment} | null>(null)', 'useState<{code: string; trackingCode?: string; method: Payment} | null>(null)'],
  ['    <p>کد پیگیری: <strong dir="ltr">{receipt.code}</strong></p>', `    {receipt.trackingCode && <p>کد ۴ رقمی پیگیری: <strong dir="ltr">{receipt.trackingCode}</strong></p>}
    <p>شمارهٔ کامل فاکتور: <strong dir="ltr">{receipt.code}</strong></p>`],
  ['این کد را برای تسویهٔ نقدی', 'شمارهٔ کامل فاکتور را برای تسویهٔ نقدی'],
  ['post<{ code: string }>(kiosk ? "kiosk" : "checkout", {', 'post<{ code: string; trackingCode?: string }>(kiosk ? "kiosk" : "checkout", {'],
  ['setReceipt({code: result.code, method: payment});', 'setReceipt({code: result.code, trackingCode: result.trackingCode, method: payment});'],
];
