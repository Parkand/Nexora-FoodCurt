"use client";
import { ReceiptFrame, sitePrintHtml } from './SitePrintPilot';
import type { PrintJob } from '@/domain/print-job';
export default function QueuedReceipt({job,allowed}: {job:PrintJob;allowed:boolean}) {
  return <ReceiptFrame html={sitePrintHtml(job.output, allowed, job.destination.width, job.state === 'confirmed')} width={job.destination.width} printLabel={allowed ? (job.state === 'confirmed' ? 'چاپ مجدد در مرورگر' : 'چاپ در مرورگر') : undefined} />;
}
