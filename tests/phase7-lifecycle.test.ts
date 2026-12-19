import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import pg from "pg";
import type { Rule } from "../domain/pdf-print";
import type { Actor, Order, Stall } from "../domain/types";

function migrate(env: NodeJS.ProcessEnv) {
  const result = spawnSync(
    process.execPath,
    ["--import", "tsx", "scripts/migrate.ts"],
    { env, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(
      `migration failed (${result.status}): ${result.stderr || result.stdout}`,
    );
  }
}

async function main() {
  const baseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  if (!baseUrl) {
    console.log("SKIP phase 7 lifecycle (set DATABASE_URL or TEST_DATABASE_URL)");
    return;
  }

  const admin = new pg.Client({ connectionString: baseUrl });
  await admin.connect();
  const dbName = `foodcurt_phase7_test_${Date.now()}_${Math.floor(Math.random() * 1e6)}`.toLowerCase();
  let created = false;
  let closeDb: (() => Promise<void>) | undefined;

  try {
    await admin.query(`CREATE DATABASE ${dbName}`);
    created = true;
    const tempUrl = new URL(baseUrl);
    tempUrl.pathname = `/${dbName}`;
    const env: NodeJS.ProcessEnv = {
      ...process.env,
      DATABASE_URL: tempUrl.toString(),
      NODE_ENV: "test",
      NODE_ROLE: "branch",
    };
    Object.assign(process.env, {
      DATABASE_URL: tempUrl.toString(),
      NODE_ENV: "test",
      NODE_ROLE: "branch",
    });

    migrate(env);
    migrate(env);

    const { db } = await import("../server/db");
    closeDb = () => db.end();
    const { touchWorkerHeartbeat, runtimeHealth } = await import(
      "../server/runtime-health"
    );
    const { saveStall } = await import("../server/stalls");
    const { saveFormula, settle } = await import("../server/finance");
    const { listFormulas, listLedger, listStatements, readStatement } =
      await import("../server/finance-store");
    const { entry } = await import("../server/ledger");
    const { beginPayment, reconcile } = await import("../server/gateway");
    const { acceptBatch } = await import("../server/sync");
    const { catalog } = await import("../server/catalog");
    const { readSettings } = await import("../server/settings");
    const { peopleOverview, savePerson, removePerson } = await import(
      "../server/stall-people"
    );
    const { blank } = await import("../domain/pdf-print");
    const { pdfCatalog, pdfRules, pdfVersion, pdfVersions, savePdf, savePdfRules } =
      await import("../server/pdf-print");
    const {
      readPrintSettings,
      savePrintSettings,
      queuePrint,
      printInbox,
      retryPrint,
      savePrintJob,
    } = await import("../server/site-print");

    await touchWorkerHeartbeat({ phase: "phase7-test" });
    const health = await runtimeHealth();
    assert.equal(health.ok, true);
    assert.equal(health.checks.db, true);
    assert.equal(health.checks.worker.ok, true);
    console.log("PASS runtime readiness reports DB and worker heartbeat");

    const fin = { id: "fin", name: "مالی", role: "finance" } as Actor;
    const mgr = { id: "mgr", name: "مدیر", role: "manager" } as Actor;
    const buyer = (phone: string) =>
      ({ id: "buyer", name: "خریدار", role: "customer", phone }) as Actor;
    const month = (
      await db.query<{ m: string }>(
        "SELECT to_char(now() AT TIME ZONE 'Asia/Tehran','YYYY-MM') AS m",
      )
    ).rows[0].m;
    await saveStall(db, {
      id: "s-fin",
      slot: 1,
      name: "غرفه مالی",
      phone: "",
      active: true,
      members: [],
      notes: [],
    } as Stall);
    await saveStall(db, {
      id: "s-print",
      slot: 2,
      name: "غرفه چاپ",
      phone: "",
      active: true,
      members: [],
      notes: [],
    } as Stall);

    let seq = 0;
    async function insertOrder(
      base: Partial<Order>,
      extra: Partial<Order> = {},
    ) {
      seq++;
      const order: Order = {
        id: randomUUID(),
        code: `ORD-${seq}-${Date.now()}`,
        token: "t",
        customer: "مشتری",
        phone: "09120000000",
        address: "",
        zone: "",
        mode: "pickup",
        created: new Date().toISOString(),
        rev: 1,
        method: "cashier",
        paid: true,
        paidAmount: 0,
        formal: true,
        restricted: false,
        quoteUntil: null,
        fee: 0,
        total: 1000,
        tickets: [
          {
            stall: "s-fin",
            version: 1,
            lines: [
              {
                id: "dish",
                stall: "s-fin",
                title: "غذا",
                price: 1000,
                qty: 1,
              },
            ],
            state: "accepted",
          },
        ],
        hold: "",
        dispatch: "waiting",
        audit: [],
        ...base,
        ...extra,
      } as Order;
      await db.query(
        "INSERT INTO orders(id,code,token_hash,phone,request_key,rev,data) VALUES($1,$2,$3,$4,$5,$6,$7)",
        [
          order.id,
          order.code,
          `hash-${randomUUID()}`,
          order.phone,
          randomUUID(),
          order.rev,
          order,
        ],
      );
      return order;
    }

    // Finance formulas, ledger, settlement and immutable statements.
    await saveFormula(
      fin as any,
      {
        name: "هزینه متغیر",
        kind: "variable",
        from: month,
        members: ["s-fin"],
        expression: "cost",
      } as any,
      false,
    );
    let formulas = await listFormulas();
    assert.equal(formulas.length, 1);
    assert.equal(formulas[0].status, "draft");
    assert.equal(formulas[0].description, "");
    const formulaId = formulas[0].id;
    await assert.rejects(() =>
      saveFormula(fin as any, { id: formulaId } as any, true),
    );
    await saveFormula(mgr as any, { id: formulaId } as any, true);
    formulas = await listFormulas();
    assert.equal(formulas[0].status, "approved");
    assert.equal(formulas[0].approvedBy, "مدیر");
    assert.ok(formulas[0].published);
    await assert.rejects(() =>
      saveFormula(mgr as any, { id: formulaId } as any, true),
    );
    await assert.rejects(() =>
      saveFormula(
        fin as any,
        {
          name: "بد",
          kind: "variable",
          from: month,
          members: ["s-fin"],
          expression: "1 / 0",
        } as any,
        false,
      ),
    );
    await assert.rejects(() =>
      saveFormula(
        fin as any,
        {
          name: "بد",
          kind: "variable",
          from: month,
          members: ["missing"],
          expression: "cost",
        } as any,
        false,
      ),
    );

    const delivered = await insertOrder(
      {
        mode: "delivery",
        paid: true,
        fee: 100,
        total: 1100,
        dispatch: "delivered",
        created: new Date().toISOString(),
      },
      {
        audit: [
          {
            at: new Date().toISOString(),
            by: "پیک",
            action: "deliver",
            note: "تحویل",
          },
        ],
      } as Partial<Order>,
    );
    await entry(fin, {
      type: "payout",
      month,
      stall: "s-fin",
      amount: 200,
      reference: "REF-P1",
      reason: "تسویه",
    } as any);
    await entry(fin, {
      type: "adjustment",
      month,
      stall: "s-fin",
      amount: -50,
      reference: "REF-A1",
      reason: "اصلاح",
    } as any);
    const ledger = await listLedger();
    assert.equal(ledger.length, 2);
    assert.equal(ledger[0].type, "adjustment");
    assert.equal(ledger[1].amount, 200);
    await assert.rejects(() =>
      entry(
        { id: "x", name: "غرفه", role: "stall", stall: "s-fin" } as Actor,
        {
          type: "payout",
          month,
          stall: "s-fin",
          amount: 1,
          reference: "NO",
          reason: "x",
        } as any,
      ),
    );

    const period = {
      month,
      cashier: 0,
      standby: 0,
      variable: 1000,
      carry: 0,
      weekly: {},
    };
    await assert.rejects(() => settle(fin as any, period as any, true));
    const preview = await settle(mgr as any, period as any, false);
    assert.equal(await readStatement(month), undefined);
    assert.equal(preview.rows.length, 2);
    const finRow = preview.rows.find((r) => r.stall === "s-fin")!;
    assert.equal(finRow.sales, 950);
    assert.equal(finRow.weekly, 200);
    assert.equal(finRow.charges, 900);
    assert.equal(finRow.balance, -150);
    assert.equal(finRow.detail.length, 1);
    assert.equal(finRow.detail[0].kind, "variable");
    assert.equal(finRow.detail[0].share, 900);
    assert.deepEqual(finRow.sources, [delivered.code, "REF-A1", "REF-P1"]);
    assert.equal(preview.fees, 100);
    const closed = await settle(mgr as any, period as any, true);
    assert.equal(closed.month, month);
    const stored = await readStatement(month);
    assert.ok(stored);
    assert.deepEqual(stored, closed);
    assert.equal((await listStatements()).length, 1);
    await assert.rejects(() => settle(mgr as any, period as any, true));
    await assert.rejects(() =>
      entry(fin, {
        type: "payout",
        month,
        stall: "s-fin",
        amount: 10,
        reference: "REF-P2",
        reason: "بسته",
      } as any),
    );
    console.log(
      "PASS finance formula/ledger/statement lifecycle and closed-period guards",
    );

    // Gateway intents: verify success and amount mismatch review.
    process.env.BANK_ADAPTER_URL = "https://bank.test/adapter/";
    process.env.BANK_ADAPTER_TOKEN = "test-token";
    process.env.PAYMENT_RETURN_URL = "https://foodcurt.test/payment/return";
    process.env.BANK_REDIRECT_HOST = "bank.test";
    let adapterMode: "valid" | "review" = "valid";
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (input: any, init: any) => {
      const url = new URL(String(input));
      const body = JSON.parse(init.body);
      if (url.pathname.endsWith("/create"))
        return { ok: true, json: async () => ({ url: "https://bank.test/pay/abc" }) };
      if (url.pathname.endsWith("/verify")) {
        const id = body.idempotencyKey;
        const row = (
          await db.query<{ amount: string; order_id: string }>(
            "SELECT amount,order_id FROM payment_intents WHERE id=$1",
            [id],
          )
        ).rows[0];
        if (adapterMode === "valid")
          return {
            ok: true,
            json: async () => ({
              status: "settled",
              idempotencyKey: id,
              amountToman: Number(row.amount),
              reference: "BANK-REF-1",
            }),
          };
        return {
          ok: true,
          json: async () => ({
            status: "settled",
            idempotencyKey: id,
            amountToman: 1,
            reference: "BANK-REF-2",
          }),
        };
      }
      throw new Error("unexpected gateway call " + url.pathname);
    }) as typeof fetch;
    const gatewayBase: Partial<Order> = {
      method: "gateway",
      paid: false,
      paidAmount: 0,
      total: 5000,
      fee: 500,
      dispatch: "waiting",
      hold: "",
      rev: 4,
      quoteUntil: new Date(Date.now() + 600000).toISOString(),
      tickets: [
        {
          stall: "s-fin",
          version: 1,
          lines: [
            {
              id: "dish",
              stall: "s-fin",
              title: "غذا",
              price: 5000,
              qty: 1,
            },
          ],
          state: "accepted",
        },
      ],
    };
    const gwOrder = await insertOrder({ phone: "09121111111", ...gatewayBase });
    const started = await beginPayment(buyer(gwOrder.phone), {
      id: gwOrder.id,
      rev: gwOrder.rev,
    });
    assert.equal(started.url, "https://bank.test/pay/abc");
    const intent = (
      await db.query<{ id: string; status: string; amount: string }>(
        "SELECT id,status,amount FROM payment_intents WHERE order_id=$1",
        [gwOrder.id],
      )
    ).rows[0];
    assert.equal(intent.status, "pending");
    assert.equal(Number(intent.amount), 5000);
    await beginPayment(buyer(gwOrder.phone), {
      id: gwOrder.id,
      rev: gwOrder.rev,
    });
    assert.equal(
      (
        await db.query("SELECT 1 FROM payment_intents WHERE order_id=$1", [
          gwOrder.id,
        ])
      ).rowCount,
      1,
    );
    const verified = await reconcile(intent.id);
    assert.deepEqual(verified, { status: "verified" });
    const paidIntent = (
      await db.query<{ status: string; reference: string }>(
        "SELECT status,reference FROM payment_intents WHERE id=$1",
        [intent.id],
      )
    ).rows[0];
    assert.equal(paidIntent.status, "verified");
    assert.equal(paidIntent.reference, "BANK-REF-1");
    const paidOrder = (
      await db.query<{ data: Order }>("SELECT data FROM orders WHERE id=$1", [
        gwOrder.id,
      ])
    ).rows[0].data;
    assert.equal(paidOrder.paid, true);
    assert.equal(paidOrder.payRef, "BANK-REF-1");
    assert.equal(
      (await db.query("SELECT 1 FROM bank_reviews WHERE id=$1", [intent.id]))
        .rowCount,
      0,
    );

    adapterMode = "review";
    const reviewOrder = await insertOrder({
      phone: "09122222222",
      ...gatewayBase,
    });
    await beginPayment(buyer(reviewOrder.phone), {
      id: reviewOrder.id,
      rev: reviewOrder.rev,
    });
    const reviewIntent = (
      await db.query<{ id: string }>(
        "SELECT id FROM payment_intents WHERE order_id=$1",
        [reviewOrder.id],
      )
    ).rows[0];
    assert.deepEqual(await reconcile(reviewIntent.id), { status: "review" });
    const reviewRow = (
      await db.query<{
        order_code: string;
        reference: string;
        amount: number;
        expected: number;
      }>(
        "SELECT order_code,reference,amount,expected FROM bank_reviews WHERE id=$1",
        [reviewIntent.id],
      )
    ).rows[0];
    assert.equal(reviewRow.order_code, reviewOrder.code);
    assert.equal(reviewRow.reference, "BANK-REF-2");
    assert.equal(reviewRow.amount, 1);
    assert.equal(reviewRow.expected, 5000);
    const heldOrder = (
      await db.query<{ data: Order }>("SELECT data FROM orders WHERE id=$1", [
        reviewOrder.id,
      ])
    ).rows[0].data;
    assert.equal(heldOrder.paid, false);
    assert.ok(heldOrder.hold);
    console.log("PASS gateway payment intent verify/review persistence");
    globalThis.fetch = originalFetch;

    // Sync snapshot ingestion and central catalog read.
    const oldRole = process.env.NODE_ROLE;
    process.env.NODE_ROLE = "central";
    const snapshotSettings = { ...(await readSettings()) };
    const snapshot = {
      dishes: [
        { id: "sync-dish", stall: "s-print", title: "همبرگر", price: 1000 },
      ],
      stalls: [
        {
          id: "s-print",
          name: "غرفه چاپ",
          active: true,
          members: [],
        },
      ],
      settings: snapshotSettings,
      origin: null,
    };
    const envs = [
      {
        id: randomUUID(),
        kind: "stall",
        entity: "s-print",
        version: 1,
        data: { id: "s-print" },
        seq: "1",
      },
    ];
    await acceptBatch(envs as any, snapshot as any);
    const centralCatalog = await catalog();
    assert.deepEqual(centralCatalog, snapshot);
    await acceptBatch(envs as any, snapshot as any);
    assert.equal(
      (await db.query("SELECT 1 FROM inbox WHERE id=$1", [envs[0].id]))
        .rowCount,
      1,
    );
    await assert.rejects(() =>
      acceptBatch([{ ...envs[0], data: { id: "different" } }] as any, snapshot as any),
    );
    assert.equal(
      (
        await db.query(
          "SELECT 1 FROM sync_state WHERE peer='branch' AND seq=1",
        )
      ).rowCount,
      1,
    );
    process.env.NODE_ROLE = oldRole ?? "branch";
    if (process.env.NODE_ROLE === "central") process.env.NODE_ROLE = "branch";
    console.log(
      "PASS sync snapshot ingestion, replay idempotence and central catalog",
    );

    // Stall people lifecycle.
    const owner = {
      id: "owner",
      name: "مسئول",
      role: "stall",
      stall: "s-fin",
    } as Actor;
    let overview = await peopleOverview(owner);
    assert.deepEqual(overview.people, []);
    const person = await savePerson(owner, {
      name: "آشپز تست",
      role: "cook",
    });
    assert.ok(person.id);
    overview = await peopleOverview(owner);
    assert.deepEqual(overview.people, [person]);
    const updated = await savePerson(owner, {
      id: person.id,
      name: "آماده ساز",
      role: "prep",
    });
    assert.equal(updated.id, person.id);
    assert.deepEqual((await peopleOverview(owner)).people, [
      { id: person.id, name: "آماده ساز", role: "prep" },
    ]);
    await removePerson(owner, person.id);
    assert.deepEqual((await peopleOverview(owner)).people, []);
    console.log("PASS stall people create/update/remove");

    // PDF templates/rules and site print settings/queue/retry.
    const initialSettings = await readPrintSettings();
    assert.equal(initialSettings.revision, 0);
    assert.deepEqual(initialSettings.destinations, []);
    const printInput = {
      revision: 0,
      destinations: [
        {
          id: "d80",
          name: "چاپگر ۸۰",
          width: 80,
          enabled: true,
          printer: "P80",
        },
        {
          id: "d58",
          name: "چاپگر ۵۸",
          width: 58,
          enabled: true,
          printer: "P58",
        },
      ],
      summary: { primary: "d80", fallback: "" },
      kitchen: { primary: "d58", fallback: "d80" },
      stalls: { "s-print": { primary: "d58", fallback: "" } },
    };
    const printSettings = await savePrintSettings(mgr, printInput);
    assert.equal(printSettings.revision, 1);
    assert.deepEqual(await readPrintSettings(), printSettings);
    await assert.rejects(() => savePrintSettings(mgr, printInput));
    await assert.rejects(() =>
      savePrintSettings(
        { id: "x", name: "غرفه", role: "stall", stall: "s-print" } as Actor,
        { ...printInput, revision: 1 },
      ),
    );
    await assert.rejects(() =>
      savePrintSettings(mgr, {
        ...printInput,
        revision: 1,
        stalls: { "s-print": { primary: "", fallback: "d58" } },
      }),
    );
    const customTemplates = { "call-center": ["date", "paid"], kitchen: [] };
    const printSettings2 = await savePrintSettings(mgr, {
      ...printInput,
      revision: 1,
      templates: customTemplates,
    });
    assert.equal(printSettings2.revision, 2);
    assert.deepEqual((await readPrintSettings()).templates, customTemplates);
    assert.equal(
      (await db.query("SELECT 1 FROM site_print_template_fields")).rowCount,
      2,
    );

    const templateDraft = {
      ...blank(80),
      schemas: [
        [
          {
            name: "orderCode",
            type: "text",
            position: { x: 2, y: 2 },
            width: 40,
            height: 8,
          },
        ],
      ],
    };
    const createdPdf = await savePdf({
      name: "قالب اول",
      width: 80,
      template: templateDraft,
    });
    assert.equal(createdPdf.revision, 1);
    await assert.rejects(() =>
      savePdf({
        id: createdPdf.id,
        revision: 2,
        name: "قالب",
        width: 80,
        template: templateDraft,
      }),
    );
    const updatedPdf = await savePdf({
      id: createdPdf.id,
      revision: 1,
      name: "قالب دوم",
      width: 80,
      template: templateDraft,
    });
    assert.equal(updatedPdf.revision, 2);
    assert.equal((await pdfCatalog())[0].name, "قالب دوم");
    assert.deepEqual(
      (await pdfVersions(createdPdf.id)).map((v) => v.revision),
      [2, 1],
    );
    assert.deepEqual(await pdfVersion(db, createdPdf.id, 1), createdPdf);
    assert.equal((await pdfVersion(db, createdPdf.id, 2))!.name, "قالب دوم");
    assert.deepEqual(await pdfRules(), { revision: 0, rules: [] });
    const pdfRule: Rule = {
      template: createdPdf.id,
      revision: 2,
      event: "manual-summary",
      destination: "d80",
      stall: "",
      payment: "any",
      mode: "",
      enabled: true,
    };
    const savedRules = await savePdfRules(
      { revision: 0, rules: [pdfRule] },
      printSettings2,
    );
    assert.deepEqual(savedRules, { revision: 1, rules: [pdfRule] });
    assert.deepEqual(await pdfRules(), savedRules);
    await assert.rejects(() =>
      savePdfRules({ revision: 0, rules: [] }, printSettings2),
    );
    await assert.rejects(() =>
      savePdfRules(
        { revision: 1, rules: [{ ...pdfRule, template: "missing" }] },
        printSettings2,
      ),
    );

    // Earlier gateway verification may legitimately enqueue a kitchen print.
    // Isolate the manual print-desk scenario from those jobs.
    await db.query("DELETE FROM site_print_jobs");
    const printOrder = await insertOrder({
      code: "PRINT-1",
      mode: "pickup",
      paid: true,
      total: 2500,
      fee: 0,
      dispatch: "waiting",
      formal: true,
      hold: "",
      tickets: [
        {
          stall: "s-print",
          version: 1,
          lines: [
            {
              id: "dish2",
              stall: "s-print",
              title: "غذا",
              price: 2500,
              qty: 1,
            },
          ],
          state: "cooking",
          started: new Date().toISOString(),
        },
      ],
    } as Partial<Order>);
    const queued = await queuePrint(mgr, {
      id: printOrder.id,
      rev: printOrder.rev,
      selection: "all",
      routing: printSettings2.revision,
    });
    assert.deepEqual(queued, {
      queued: 2,
      existing: 0,
      unrouted: 0,
      excluded: 0,
      notReady: 0,
    });
    assert.deepEqual(
      await queuePrint(mgr, {
        id: printOrder.id,
        rev: printOrder.rev,
        selection: "all",
        routing: printSettings2.revision,
      }),
      { queued: 0, existing: 2, unrouted: 0, excluded: 0, notReady: 0 },
    );
    assert.equal(
      (await db.query("SELECT 1 FROM site_print_jobs")).rowCount,
      2,
    );
    const inbox = await printInbox(mgr, "", "");
    assert.equal(inbox.length, 2);
    assert.ok(
      inbox.some(
        (item) =>
          item.job.pdf?.id === createdPdf.id &&
          item.job.delivery === "windows-pdf",
      ),
    );
    const normal = inbox.find((item) => !item.job.pdf)!.job;
    assert.equal(normal.delivery, "windows");
    assert.ok(normal.rows?.length);
    assert.ok(
      await printInbox(mgr, "d80", "pending").then((rows) =>
        rows.every((r) => r.job.destination.id === "d80"),
      ),
    );
    await savePrintJob(db, {
      ...normal,
      state: "failed",
      message: "failed test",
    });
    await retryPrint(mgr, normal.id);
    const retried = (
      await db.query<{ job: any }>(
        "SELECT job FROM site_print_jobs WHERE id=$1",
        [normal.id],
      )
    ).rows[0].job;
    assert.equal(retried.state, "pending");
    assert.equal(retried.message, null);
    assert.equal(retried.claimedAt, null);
    await savePrintJob(db, {
      ...retried,
      state: "submitted",
      templateVersion: undefined,
    });
    await retryPrint(mgr, normal.id);
    const oldJob = (
      await db.query<{ job: any }>(
        "SELECT job FROM site_print_jobs WHERE id=$1",
        [normal.id],
      )
    ).rows[0].job;
    assert.ok(oldJob.reprintId);
    assert.equal(oldJob.message, "چاپ مجدد در صف ثبت شد.");
    const reprint = (
      await db.query<{ job: any }>(
        "SELECT job FROM site_print_jobs WHERE id=$1",
        [oldJob.reprintId],
      )
    ).rows[0].job;
    assert.equal(reprint.parent, normal.id);
    assert.equal(reprint.id, oldJob.reprintId);
    assert.ok(reprint.templateVersion.endsWith(":legacy-v3"));
    assert.equal(
      (await db.query("SELECT 1 FROM site_print_jobs")).rowCount,
      3,
    );
    assert.ok(
      (
        await db.query(
          "SELECT 1 FROM site_print_template_versions WHERE id=$1",
          [reprint.templateVersion],
        )
      ).rowCount,
    );
    const legacyVersion = (
      await db.query<{
        kind: string;
        revision: string | null;
        fields: string[];
      }>(
        "SELECT kind,revision,fields FROM site_print_template_versions WHERE id=$1",
        [reprint.templateVersion],
      )
    ).rows[0];
    assert.equal(legacyVersion.kind, "kitchen");
    assert.equal(legacyVersion.revision, null);
    assert.deepEqual(legacyVersion.fields, [
      "date",
      "stall",
      "ticketVersion",
    ]);
    console.log(
      "PASS print settings, PDF templates/rules, queue/inbox/retry/reprint persistence",
    );

    console.log("PASS all phase 7 lifecycle checks");
  } finally {
    if (closeDb) await closeDb().catch(() => {});
    if (created) {
      await admin
        .query(
          "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()",
          [dbName],
        )
        .catch(() => {});
      await admin.query(`DROP DATABASE IF EXISTS ${dbName}`).catch(() => {});
    }
    await admin.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
