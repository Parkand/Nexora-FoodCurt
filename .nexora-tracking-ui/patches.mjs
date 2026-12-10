export const patches = {
  'components/tracking/TrackingForm.tsx': [
    ['  const [filter, setFilter] = useState(code || "");', '  const [filter, setFilter] = useState(code || "");\n  const [invoiceDraft, setInvoiceDraft] = useState(code || "");'],
    [`      <div className={styles.search}>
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
      </div>`, `      <section className={\`panel \${styles.search}\`} aria-labelledby="tracking-lookup-title" dir="rtl">
        <h2 id="tracking-lookup-title">جست‌وجوی سفارش</h2>
        <div className={styles.fields}>
          <div className={styles.field}>
            <label htmlFor="short-tracking-code">کد ۴ رقمی پیگیری</label>
            <input id="short-tracking-code" className={styles.short} type="text" inputMode="numeric"
              dir="ltr" autoComplete="off" placeholder="کد روی رسید" value={trackingCode}
              aria-describedby="short-tracking-help"
              onChange={(event) => {
                const next = normalizeTrackingDigits(event.target.value).replace(/[^0-9]/g, "").slice(0, 4);
                if (next !== trackingCode) setLookup(undefined);
                setTrackingCode(next);
                if (next && filter) { setFilter(""); setInvoiceDraft(""); }
              }} />
            <p id="short-tracking-help">کد چهاررقمی روی رسید سفارش‌های جدید است.</p>
          </div>
          <form className={styles.field} aria-label="جست‌وجو با شمارهٔ کامل فاکتور" onSubmit={(event) => {
            event.preventDefault();
            const invoice = normalizeTrackingDigits(invoiceDraft).trim();
            setTrackingCode("");
            setLookup(undefined);
            setFilter(invoice);
          }}>
            <label htmlFor="full-invoice-code">شمارهٔ کامل فاکتور</label>
            <div className={styles.invoiceRow}>
              <input id="full-invoice-code" type="search" dir="ltr" autoComplete="off"
                spellCheck={false} value={invoiceDraft} aria-describedby="full-invoice-help"
                onChange={(event) => setInvoiceDraft(event.target.value)} />
              <button type="submit" className="btn">جست‌وجو</button>
            </div>
            <p id="full-invoice-help">برای سفارش‌های قدیمی هم از شمارهٔ کامل استفاده کنید.</p>
          </form>
        </div>
        {searchMessage && <p role="status">{searchMessage}</p>}
        {!trackingCode && filter && <p role="status">{visible.length ? 'نتیجهٔ جست‌وجوی شمارهٔ فاکتور نمایش داده شد.' : 'سفارشی با این شماره در فهرست حساب شما پیدا نشد.'}</p>}
      </section>`],
    ['{!trackingCode && !visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}', '{!trackingCode && !filter && !visible.length && <div className="empty">سفارشی برای نمایش وجود ندارد.</div>}'],
  ],
  'components/tracking/TrackingLookup.module.css': [
    [`.search {
  display: grid;
  justify-items: start;
  gap: .45rem;
  width: min(100%, 32rem);
  box-sizing: border-box;
  padding: clamp(.75rem, 3vw, 1.1rem);
  border: 1px solid var(--line, #d7d1d5);
  border-radius: .9rem;
}
.search label { font-weight: 700; }
.search p { margin: 0; font-size: .875rem; }
.search input { box-sizing: border-box; min-width: 0; width: 100%; min-height: 48px; font-size: 16px; }
.search .short { font-size: 1.3rem; letter-spacing: .28em; text-align: center; font-variant-numeric: tabular-nums; }
.search details { width: 100%; }
.search details summary { cursor: pointer; min-height: 44px; align-content: center; }`, `.search {
  display: grid;
  gap: .85rem;
  width: 100%;
  min-width: 0;
  justify-self: stretch;
  box-sizing: border-box;
  padding: clamp(14px, 3vw, 25px);
}
.search h2 { margin: 0; font-size: clamp(1rem, 3vw, 1.25rem); }
.fields { display: grid; gap: 1rem; grid-template-columns: repeat(2, minmax(0, 1fr)); }
.field { display: grid; gap: .4rem; align-content: start; min-width: 0; margin: 0; }
.search label { font-weight: 700; }
.search p { margin: 0; font-size: .875rem; }
.search input { box-sizing: border-box; min-width: 0; width: 100%; height: 48px; font-size: 16px; }
.search .short { font-size: 1.3rem; letter-spacing: .28em; text-align: center; font-variant-numeric: tabular-nums; }
.search .short::placeholder { font-size: 1rem; letter-spacing: normal; }
.invoiceRow { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .5rem; }
.invoiceRow button { min-height: 48px; white-space: nowrap; }
@media (max-width: 600px) {
  .fields { grid-template-columns: minmax(0, 1fr); }
}
@media (max-width: 360px) {
  .invoiceRow { grid-template-columns: minmax(0, 1fr); }
}`],
  ],
};
