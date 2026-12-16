'use client';
import { ReceiptFrame, receiptHtml } from './SitePrintPilot';
import { receiptRows } from '@/domain/receipt-template';
import type { PrintJob } from '@/domain/print-job';
export default function QueuedReceipt({job,allowed}:{job:PrintJob;allowed:boolean}){
  return <ReceiptFrame html={receiptHtml(job.rows??receiptRows(job.output),allowed,job.destination.width)} width={job.destination.width}/>;
}
