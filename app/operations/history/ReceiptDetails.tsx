"use client";

import { useId, useRef, type ReactNode } from "react";
import { ChevronLeft, X } from "lucide-react";
import styles from "./ReceiptHistory.module.css";

export default function ReceiptDetails({ code, children }: { code: string; children: ReactNode }) {
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  return (
    <div className={styles.details}>
      <button type="button" className={styles.detailsTrigger} aria-haspopup="dialog" aria-controls={id}
        aria-label={`جزئیات فاکتور ${code}`} onClick={() => modal.current?.showModal()}>
        جزئیات فاکتور <ChevronLeft size={16} aria-hidden="true" />
      </button>
      <dialog id={id} ref={modal} className={`${styles.modal} ${styles.detailsModal}`} aria-labelledby={`${id}-title`} dir="rtl">
        <header className={styles.modalHeader}>
          <h2 id={`${id}-title`}>جزئیات فاکتور <bdi>{code}</bdi></h2>
          <button type="button" className={styles.iconButton} aria-label="بستن جزئیات" onClick={() => modal.current?.close()}><X size={19} aria-hidden="true" /></button>
        </header>
        <div className={styles.detailsBody}>{children}</div>
      </dialog>
    </div>
  );
}
