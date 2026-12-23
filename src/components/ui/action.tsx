"use client";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { api } from "@/lib/api-client";
import { Button, type ButtonStyle } from "./button";
import { Dialog } from "./dialog";
import { ApiForm, Submit } from "./form";
import { toast } from "./toast";

type Method = "POST" | "PUT" | "PATCH" | "DELETE";
type Props = ButtonStyle & {
  path: string; method?: Method; body?: Record<string, unknown>; children: ReactNode; success?: string; redirectTo?: string; className?: string; label?: string;
  /** Asks first. Used for anything that cannot be undone. */
  confirm?: { title: string; body: string; action: string };
};

/** One button, one API call. */
export function ActionButton({ path, method = "POST", body, children, success, redirectTo, confirm, className, label, ...style }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  async function run() {
    setBusy(true);
    try {
      await api(method, path, { body });
      if (success) toast(success);
      setAsking(false);
      if (redirectTo) router.push(redirectTo);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "bad");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button {...style} className={className} aria-label={label} busy={busy && !asking} onClick={confirm ? () => setAsking(true) : run}>{children}</Button>
      {confirm && (
        <Dialog open={asking} onClose={() => setAsking(false)} title={confirm.title}>
          <p className="mb-6">{confirm.body}</p>
          <div className="flex flex-wrap gap-3">
            <Button variant={style.variant === "danger" ? "danger" : "primary"} busy={busy} onClick={run}>{confirm.action}</Button>
            <Button variant="secondary" onClick={() => setAsking(false)}>Go back</Button>
          </div>
        </Dialog>
      )}
    </>
  );
}

/** A button that opens a small form. The form closes itself once the API accepts it. */
export function FormButton({ title, trigger, path, method, extra, success, submit, children, idempotent, className, label, wide, redirectTo, ...style }: ButtonStyle & {
  title: string; trigger: ReactNode; path: string; method?: Method; extra?: Record<string, unknown>; success?: string; submit: string; children?: ReactNode; idempotent?: boolean; className?: string; label?: string; wide?: boolean; redirectTo?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button {...style} className={className} aria-label={label} onClick={() => setOpen(true)}>{trigger}</Button>
      <Dialog open={open} onClose={() => setOpen(false)} title={title} wide={wide}>
        <ApiForm action={path} method={method} extra={extra} success={success} idempotent={idempotent} redirectTo={redirectTo} onDone={() => setOpen(false)}>
          {children}
          <Submit variant={style.variant === "danger" ? "danger" : "primary"}>{submit}</Submit>
        </ApiForm>
      </Dialog>
    </>
  );
}
