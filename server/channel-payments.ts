import {db, put, tx} from './db';
export const paymentOptions = {gateway:'درگاه اینترنتی', transfer:'کارت‌به‌کارت', terminal:'کارت‌خوان پیک', cashier:'صندوق حضوری'} as const;
export type Method = keyof typeof paymentOptions;
export type Channel = 'site' | 'kiosk';
export const channels = ['site','kiosk'] as const;
export const methods = Object.keys(paymentOptions) as Method[];
export type PaymentSettings = Record<Channel, Record<Method, boolean>>;
const defaults: PaymentSettings = {site:{gateway:true,transfer:true,terminal:true,cashier:false},kiosk:{gateway:false,transfer:false,terminal:false,cashier:true}};
function parse(value: unknown): PaymentSettings {
  const source = value as Partial<Record<Channel, Partial<Record<Method, unknown>>>> | null;
  const result: PaymentSettings = {site:{...defaults.site},kiosk:{...defaults.kiosk}};
  for (const channel of channels) for (const method of methods) {
    const enabled = source?.[channel]?.[method];
    if (typeof enabled === 'boolean') result[channel][method] = enabled;
  }
  return result;
}
export async function readPaymentSettings() {
  const found = await db.query('SELECT data FROM objects WHERE kind=$1 AND id=$2',['channel-payments','main']);
  return parse(found.rows[0]?.data);
}
export async function savePaymentSettings(input: PaymentSettings) {
  await tx(c=>put(c,'channel-payments','main',parse(input)));
}
