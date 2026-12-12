import assert from "node:assert/strict";
import { channels, methods, parsePaymentForm, type Channel, type Method, type PaymentSettings } from "../domain/channel-payments";

const base: PaymentSettings = {
  site: { gateway: true, transfer: true, cashier: false },
  kiosk: { gateway: false, transfer: false, cashier: true },
};
const keyOf = (channel: Channel, method: Method) => `${channel}:${method}` as const;

function form(input: {
  values?: Record<string, string>;
  omit?: string;
  duplicate?: { key: string; value: string };
} = {}) {
  const data = new FormData();
  for (const channel of channels) for (const method of methods) {
    const key = keyOf(channel, method);
    if (key === input.omit) continue;
    data.append(key, input.values?.[key] ?? (base[channel][method] ? "on" : "off"));
    if (input.duplicate?.key === key) data.append(key, input.duplicate.value);
  }
  return data;
}

function merge(parsed: Extract<ReturnType<typeof parsePaymentForm>, { ok: true }>) {
  const next: PaymentSettings = { site: { ...base.site }, kiosk: { ...base.kiosk } };
  for (const channel of channels) for (const method of methods) {
    next[channel][method] = parsed.values[keyOf(channel, method)];
  }
  return next;
}

// 1. An intentional "off" is stored while every other method keeps its value.
const intentionalOff = parsePaymentForm(form({ values: { "site:gateway": "off" } }));
if (!intentionalOff.ok) throw new Error(`unexpected rejection: ${intentionalOff.reason}`);
const saved = merge(intentionalOff);
assert.deepEqual(saved, {
  site: { gateway: false, transfer: true, cashier: false },
  kiosk: { gateway: false, transfer: false, cashier: true },
});
assert.equal(Object.keys(intentionalOff.values).length, channels.length * methods.length);
console.log("PASS  intentional off is explicit and other methods stay unchanged");

// 2. A missing pair is rejected, so the caller has nothing to save.
assert.deepEqual(parsePaymentForm(form({ omit: "kiosk:cashier" })), {
  ok: false, key: "kiosk:cashier", reason: "missing",
});
console.log("PASS  missing channel/method value is rejected");

// 3. A duplicated pair is rejected instead of taking the first/last value.
assert.deepEqual(parsePaymentForm(form({ duplicate: { key: "site:transfer", value: "off" } })), {
  ok: false, key: "site:transfer", reason: "duplicate",
});
console.log("PASS  duplicated channel/method value is rejected");

// 4. Values other than the explicit on/off pair are rejected.
assert.deepEqual(parsePaymentForm(form({ values: { "site:cashier": "maybe" } })), {
  ok: false, key: "site:cashier", reason: "invalid",
});
console.log("PASS  invalid channel/method value is rejected");

console.log("payment settings targeted tests: 4 passed");
