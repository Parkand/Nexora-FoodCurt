import type { PrintDestination } from './print-routing';
import type { SitePrintOutput } from './site-print-plan';
export type PrintJob = { id: string; orderId: string; destination: PrintDestination; fallback: boolean; output: SitePrintOutput; created: string; state: 'pending' | 'confirmed'; started?: string; confirmedBy?: string };
