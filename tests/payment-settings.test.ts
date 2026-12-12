import assert from "node:assert/strict";
import {
  channels,
  methods,
  parsePaymentForm,
  type Channel,
  type Method,
  type PaymentSettings,
} from "../domain/channel-payments";

type Store = { payments: PaymentSettings; transferCard: string };

const initial: Store = {
  payments: {
    site: { gateway: true, transfer: true, cashier: false },
    kiosk: { gateway: false, transfer: false, cashier: true },
  },
  transferCard: "6104-3378-0000-0000",
};
const snapshot = (): Store => ({
  payments: {
    site: { ...initial.payments.site },
    kiosk: { ...initial.payments.kiosk },
  },
  transferCard: initial.transferCard,
});
const keyOf = (channel: Channel, method: Method) => `${channel}:${method}` as const;

/** Builds a browser-like FormData from the saved settings, then applies overrides. */
function form(overrides: {
  values?: Partial<Record<`${Channel}:${Method}`, string>>;
  omit?: `${Channel}:${Method}`;
  append?: { key: `${Channel}:${Method}`; value: string };
} = {}) {
  const data = new FormData();
  for (const channel of channels) for (const method of methods) {
    const key = keyOf(channel, method);
    if (key === overrides.omit) continue;
    data.append(key, overrides.values?.[key] ?? (initial.payments[channel][method] ? "on" : "off"));
    if (overrides.append?.key === key) data.append(key, overrides.append.value);
  }
  return data;
}

/**
 * Mirrors the server action: the store is touched only after the form passes
 * validation, so a rejected request leaves both settings and card untouched.
 */
function savePaymentSettingsAction(store: Store, data: FormData) {
  const parsed = parsePaymentForm(data);
  if (!parsed.ok) return parsed;
  for (const channel of channels) for (const method of methods) {
    store.payments[channel][method] = parsed.values[keyOf(channel, method)];
  }
  return parsed;
}

// 1. Intentional "off": stored exactly, every other method and the card unchanged.
{
  const store = snapshot();
  const result = savePaymentSettingsAction(store, form({ values: { "site:gateway": "off" } }));
  assert.equal(result.ok, true, "a complete form with one explicit off must be accepted");
  assert.deepEqual(store.payments, {
    site: { gateway: false, transfer: true, cashier: false },
    kiosk: { gateway: false, transfer: false, cashier: true },
  });
  assert.equal(store.transferCard, initial.transferCard);
  console.log("PASS  intentional off saved; other methods and destination card unchanged");
}

// 2. Rejections happen before any write: one case per failure mode.
const rejected: Array<[string, `${Channel}:${Method}`, FormData]> = [
  ["missing pair", "kiosk:cashier", form({ omit: "kiosk:cashier" })],
  ["duplicated pair", "site:transfer", form({ append: { key: "site:transfer", value: "off" } })],
  ["invalid value", "site:cashier", form({ values: { "site:cashier": "maybe" } })],
];
for (const [label, key, data] of rejected) {
  const store = snapshot();
  const before = JSON.stringify(store);
  const result = savePaymentSettingsAction(store, data);
  assert.equal(result.ok, false, `${label} must be rejected`);
  if (result.ok) throw new Error("unreachable");
  assert.equal(result.key, key);
  assert.equal(JSON.stringify(store), before, `${label} must not change stored settings`);
  assert.equal(store.transferCard, initial.transferCard);
  console.log(`PASS  ${label} rejected with no settings change (${result.reason})`);
}

console.log("payment settings targeted tests: 2 scenarios / 4 checks passed");
