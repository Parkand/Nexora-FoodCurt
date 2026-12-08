"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { msg,toast } from "./client";
export default function ActionForm({
  children,
  submit,
  label,
}: {
  children: React.ReactNode;
  submit: (form: FormData) => Promise<unknown>;
  label: string;
}) {
  const router = useRouter(),
    [status, setStatus] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      className="form panel"
      onSubmit={async (event) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setStatus("");
        try {
          await submit(new FormData(event.currentTarget));
          
          router.refresh();
        } catch (error) {
          toast(msg(error),true);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      <button className="btn" disabled={busy}>
        {label}
      </button>
      {status && <p role="status">{status}</p>}
    </form>
  );
}
