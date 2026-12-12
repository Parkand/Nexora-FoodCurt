import {db, put, tx, type Conn} from './db';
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
  const found = await c.query('SELECT data FROM objects WHERE kind=$1 AND id=$2',['channel-payments','main']);
  return parsePaymentSettings(found.rows[0]?.data);
}
export async function savePaymentSettings(input: PaymentSettings) {
  await tx(c=>put(c,'channel-payments','main',parsePaymentSettings(input)));
}
