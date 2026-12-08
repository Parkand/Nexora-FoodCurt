import {periodLabel} from "../domain/calendar";
import type { Entry } from "./ledger";
import { randomUUID } from "node:crypto";
import { db, put, tx, objects, event, type Conn } from "./db";
import type { Formula, Actor, Order, Stall } from "../domain/types";
import { insist } from "../domain/rules";
import { allocate, evaluate, netCosts } from "../domain/formulas";
type Kind = Formula["kind"];
export type Period = {
  month: string;
  cashier: number;
  standby: number;
  variable: number;
  carry: number;
  weekly: Record<string, number>;
};
export type Statement = {
  month: string;
  closedBy: string;
  date: string;
  costs: Period;
  fees: number;
  carry: number;
  rows: {
    stall: string;
    sales: number;
    weekly: number;
    units: number;
    charges: number;
    balance: number;
    sources: string[];
    detail: {
      kind: Kind;
      share: number;
      cost: number;
      expression: string;
      version: string;
      members: number;
      totalUnits: number;
    }[];
  }[];
};
export async function saveFormula(
  user: Actor,
  body: Formula,
  approve: boolean,
) {
  insist(["finance", "manager"].includes(user.role), "دسترسی مالی لازم است");
  return tx(async (client) => {
    if (approve) {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      const formula = (
        await client.query(
          "SELECT data FROM objects WHERE kind='formula' AND id=$1 FOR UPDATE",
          [body.id],
        )
      ).rows[0]?.data as Formula;
      insist(formula?.status === "draft", "نسخه پیش‌نویس یافت نشد");
      formula.status = "approved";
      formula.approvedBy = user.name;
      formula.published = new Date().toISOString();
      await put(client, "formula", formula.id, formula);
      for (const stall of formula.members)
        await client.query(
          "INSERT INTO notices(recipient,message) VALUES($1,$2)",
          [
            stall,
            formula.name + " | " + formula.expression + " | " + periodLabel(formula.from),
          ],
        );
      await event(client, "formula", formula.id, 2, formula);
      return;
    }
    insist(
      body.name?.trim() &&
        ["cashier", "variable", "standby"].includes(body.kind) &&
        /^\d{4}-(0[1-9]|1[0-2])$/.test(body.from),
      "نام، نوع یا دوره نامعتبر",
    );
    const valid = await objects<Stall>("stall", client);
    insist(
      body.members.length > 0 &&
        new Set(body.members).size === body.members.length &&
        body.members.every((id) => valid.some((stall) => stall.id === id)),
      "غرفه‌های مشمول نامعتبرند",
    );
    evaluate(body.expression, {
      cost: 100,
      members: 2,
      units: 1,
      totalUnits: 2,
    });
    const formula: Formula = {
      id: randomUUID(),
      name: body.name.trim(),
      description: String(body.description || "").slice(0, 1000),
      expression: body.expression,
      kind: body.kind,
      from: body.from,
      members: body.members,
      status: "draft",
      author: user.name,
    };
    await put(client, "formula", formula.id, formula);
    await event(client, "formula", formula.id, 1, formula);
  });
}
export async function calculate(client: Conn, user: Actor, period: Period) {
  insist(/^\d{4}-(0[1-9]|1[0-2])$/.test(period.month), "دوره معتبر نیست");
  const money = (n: number) =>
    insist(Number.isSafeInteger(n) && n >= 0, "مبالغ باید صحیح و نامنفی باشند");
  [
    period.cashier,
    period.standby,
    period.variable,
    period.carry,
    ...Object.values(period.weekly),
  ].forEach(money);
  const orders = (
    await client.query(
      "SELECT data FROM orders WHERE data->>'dispatch'='delivered' AND to_char((SELECT max((e->>'at')::timestamptz) FROM jsonb_array_elements(data->'audit') e WHERE e->>'action'='deliver') AT TIME ZONE 'Asia/Tehran','YYYY-MM')=$1",
      [period.month],
    )
  ).rows.map((row) => row.data as Order);
  const stalls = await objects<Stall>("stall", client);
  const fees = orders
    .filter((order) => order.paid && order.mode === "delivery")
    .reduce((sum, order) => sum + order.fee, 0);
  const costs = netCosts(period.carry, fees, period.variable, period.standby);
  const ledger = (await objects<Entry>("ledger", client)).filter(
    (item) => item.month === period.month,
  );
  const rows: Statement["rows"] = stalls.map((stall) => {
    const own = orders.filter((order) =>
      order.tickets.some((t) => t.stall === stall.id),
    );
    const entries = ledger.filter((item) => item.stall === stall.id);
    return {
      stall: stall.id,
      sales:
        entries
          .filter((item) => item.type === "adjustment")
          .reduce((sum, item) => sum + item.amount, 0) +
        own.reduce(
          (sum, order) =>
            sum +
            order.tickets
              .filter((t) => t.stall === stall.id)
              .flatMap((t) => t.lines)
              .reduce((v, line) => v + line.price * line.qty, 0),
          0,
        ),
      weekly: entries
        .filter((item) => item.type === "payout")
        .reduce((sum, item) => sum + item.amount, 0),
      units: own
        .filter((order) => order.mode === "delivery")
        .reduce((sum, order) => sum + 1 / order.tickets.length, 0),
      charges: 0,
      balance: 0,
      sources: [
        ...own.map((order) => order.code),
        ...entries.map((item) => item.reference),
      ],
      detail: [],
    };
  });
  const formulas = (await objects<Formula>("formula", client))
    .filter((f) => f.status === "approved" && f.from <= period.month)
    .sort(
      (a, b) =>
        b.from.localeCompare(a.from) ||
        b.published!.localeCompare(a.published!),
    );
  for (const kind of ["cashier", "standby", "variable"] as const) {
    const cost = kind === "cashier" ? period.cashier : costs[kind];
    if (!cost) continue;
    const formula = formulas.find((f) => f.kind === kind);
    insist(formula, "فرمول مصوب این دوره برای " + kind + " وجود ندارد");
    const members = rows.filter((row) => formula.members.includes(row.stall));
    const units = Object.fromEntries(
      members.map((row) => [row.stall, row.units]),
    );
    const shares = allocate(cost, units, formula.expression);
    for (const row of members) {
      row.charges += shares[row.stall];
      row.detail.push({
        kind,
        share: shares[row.stall],
        cost,
        expression: formula.expression,
        version: formula.id,
        members: members.length,
        totalUnits: Object.values(units).reduce((a, b) => a + b, 0),
      });
    }
  }
  for (const row of rows) row.balance = row.sales - row.weekly - row.charges;
  return {
    month: period.month,
    closedBy: user.name,
    date: new Date().toISOString(),
    costs: period,
    fees,
    carry: costs.carry,
    rows,
  } satisfies Statement;
}
export async function settle(user: Actor, period: Period, close: boolean) {
  insist(
    ["finance", "manager"].includes(user.role) &&
      (!close || user.role === "manager"),
    "مجوز مالی لازم است",
  );
  return tx(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      "period:" + period.month,
    ]);
    insist(
      !(
        await client.query(
          "SELECT 1 FROM objects WHERE kind='statement' AND id=$1",
          [period.month],
        )
      ).rowCount,
      "دوره بسته شده است",
    );
    const report = await calculate(client, user, period);
    if (close) {
      await put(client, "statement", period.month, report);
      await event(client, "statement", period.month, 1, report);
    }
    return report;
  });
}
