import type { ReceiptRow } from './receipt-template';
import type { PrintDestination } from './print-routing';
import type { SitePrintOutput } from './site-print-plan';
export type PrintJob = { id: string; orderId: string; destination: PrintDestination; fallback: boolean; output: SitePrintOutput; created: string; state: 'pending' | 'confirmed' | 'sending' | 'submitted' | 'failed' | 'uncertain' | 'blocked' | 'cancelled'; started?: string; templateVersion?: string; rows?: ReceiptRow[]; pdf?: {id:string;revision:number;width:58|80;route:string;fields:Record<string,string>}; delivery?: 'windows'|'windows-pdf'; claimedAt?: string; message?: string; parent?:string; attempts?:number; reprintId?:string; confirmedBy?: string };
