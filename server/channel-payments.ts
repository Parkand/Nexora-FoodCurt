import {db, tx, type Conn} from './db';
import {channels, methods, type Method, type Channel, type PaymentSettings} from '../domain/channel-payments';
export {paymentOptions, channels, methods} from '../domain/channel-payments';
export type {Method, Channel, PaymentSettings} from '../domain/channel-payments';
const defaults: PaymentSettings = {site:{gateway:true,transfer:true,cashier:false},kiosk:{gateway:false,transfer:false,cashier:true}};
export function parsePaymentSettings(value: unknown): PaymentSettings {
  const source = value as Partial<Record<Channel, Partial<Record<Method, unknown>>>> | null;
  const result: PaymentSettings = {site:{...defaults.site},kiosk:{...defaults.kiosk}};
  for (const channel of channels) for (const method of methods) {
    const enabled = source?.[channel]?.[method];
    if (typeof enabled === 'boolean') result[channel][method] = enabled;
  }
  return result;
}
export async function readPaymentSettings(c: Pick<Conn, 'query'> = db) {
  const rows = (await c.query('SELECT channel, method, enabled FROM channel_payment_settings')).rows;
  const stored: Partial<Record<Channel, Partial<Record<Method, boolean>>>> = {};
  for (const row of rows) {
    const channel = row.channel as Channel, method = row.method as Method;
    if (!channels.includes(channel) || !methods.includes(method)) continue;
    (stored[channel] ??= {})[method] = row.enabled === true;
  }
  return parsePaymentSettings(stored);
}
export async function writePaymentSettings(c: Pick<Conn, 'query'>, input: PaymentSettings) {
  const value = parsePaymentSettings(input);
  for (const channel of channels) for (const method of methods) {
    await c.query(
      'INSERT INTO channel_payment_settings(channel, method, enabled) VALUES($1, $2, $3) ON CONFLICT (channel, method) DO UPDATE SET enabled=EXCLUDED.enabled',
      [channel, method, value[channel][method]],
    );
  }
}
export async function savePaymentSettings(input: PaymentSettings) {
  await tx(c=>writePaymentSettings(c, input));
}
