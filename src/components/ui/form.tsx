"use client";
import { useRouter } from "next/navigation";
import { createContext, useContext, useId, useRef, useState, type ComponentProps, type FormEvent, type ReactNode } from "react";
import { api, ApiError } from "@/lib/api-client";
import { cn } from "@/lib/format";
import { Button, type ButtonStyle } from "./button";
import { toast } from "./toast";

const Context = createContext<{ errors: Record<string, string>; busy: boolean; clear: (name: string) => void }>({ errors: {}, busy: false, clear: () => {} });
export const useFormState = () => useContext(Context);

/** Reads named controls into JSON: checkboxes become booleans, dotted names become nested objects, and `name#json` carries structured data. */
export function readForm(form: HTMLFormElement): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const set = (path: string, value: unknown) => {
    const keys = path.split(".");
    const last = keys.pop()!;
    let node = out;
    for (const k of keys) node = (node[k] ??= {}) as Record<string, unknown>;
    node[last] = value;
  };
  for (const el of Array.from(form.elements)) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) || !el.name || el.disabled) continue;
    if (el.name.endsWith("#json")) set(el.name.slice(0, -5), JSON.parse(el.value));
    else if (el instanceof HTMLInputElement && el.type === "checkbox") set(el.name, el.checked);
    else if (el instanceof HTMLInputElement && el.type === "radio") { if (el.checked) set(el.name, el.value); }
    else set(el.name, el.value);
  }
  return out;
}

type FormProps<T> = {
  action: string;
  method?: "POST" | "PUT" | "PATCH" | "DELETE";
  /** Merged over the form fields, or a function that builds the body from them. */
  extra?: Record<string, unknown> | ((values: Record<string, unknown>) => Record<string, unknown>);
  success?: string;
  redirectTo?: string | ((data: T) => string);
  onDone?: (data: T) => void;
  reset?: boolean;
  idempotent?: boolean;
  children: ReactNode;
  className?: string;
  label?: string;
};

/** A form that submits to the REST API, shows errors beside the fields they belong to, and refreshes server data. */
export function ApiForm<T = unknown>({ action, method = "POST", extra, success, redirectTo, onDone, reset, idempotent, children, className, label }: FormProps<T>) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const key = useRef<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const values = readForm(form);
    const body = typeof extra === "function" ? extra(values) : { ...values, ...extra };
    // The key survives network failures, so retrying cannot create a duplicate.
    if (idempotent) key.current ??= crypto.randomUUID();
    setBusy(true); setErrors({}); setMessage(null);
    try {
      const data = await api<T>(method, action, { body, idempotencyKey: key.current ?? undefined });
      key.current = null;
      if (success) toast(success);
      if (reset) form.reset();
      onDone?.(data);
      if (redirectTo) router.push(typeof redirectTo === "function" ? redirectTo(data) : redirectTo);
      router.refresh();
    } catch (error) {
      const e = error as ApiError;
      if (e.code !== "OFFLINE" && e.code !== "INTERNAL") key.current = null;
      setErrors(e.fields ?? {});
      setMessage(e.message);
      const first = Object.keys(e.fields ?? {})[0];
      if (first) requestAnimationFrame(() => (form.elements.namedItem(first) as HTMLElement | null)?.focus?.());
    } finally {
      setBusy(false);
    }
  }
  const clear = (name: string) => setErrors(({ [name]: _, ...rest }) => rest);
  return (
    <Context.Provider value={{ errors, busy, clear }}>
      <form onSubmit={submit} noValidate aria-label={label} className={cn("grid gap-5", className)}>
        {children}
        {message && <p role="alert" className="rounded-lg bg-danger-soft px-4 py-3 text-danger">{message}</p>}
      </form>
    </Context.Provider>
  );
}

export function Submit({ children, className, ...style }: { children: ReactNode; className?: string } & ButtonStyle) {
  const { busy } = useFormState();
  return <Button type="submit" busy={busy} className={cn("justify-self-start", className)} {...style}>{children}</Button>;
}

function useField(name: string, hint?: ReactNode) {
  const { errors, clear } = useFormState();
  const id = useId();
  const error = errors[name];
  return { id, error, props: { id, name, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-e` : hint ? `${id}-h` : undefined, onInput: () => error && clear(name) } };
}
type Shared = { name: string; label: ReactNode; hint?: ReactNode; optional?: boolean; fieldClass?: string };

function Frame({ id, label, hint, error, optional, children, fieldClass }: Omit<Shared, "name"> & { id: string; error?: string; children: ReactNode }) {
  return (
    <div className={cn("grid content-start gap-1.5", fieldClass)}>
      <label htmlFor={id} className="font-medium">{label}{optional && <span className="font-normal text-muted"> (optional)</span>}</label>
      {children}
      {error ? <p id={`${id}-e`} className="text-[0.95rem] text-danger">{error}</p> : hint ? <p id={`${id}-h`} className="text-[0.95rem] text-muted">{hint}</p> : null}
    </div>
  );
}

export function Field({ name, label, hint, optional, fieldClass, className, prefix, ...props }: Shared & Omit<ComponentProps<"input">, "name" | "prefix"> & { prefix?: string }) {
  const f = useField(name, hint);
  return (
    <Frame id={f.id} label={label} hint={hint} error={f.error} optional={optional} fieldClass={fieldClass}>
      <div className="relative">
        {prefix && <span aria-hidden className="absolute inset-y-0 left-3 flex items-center text-muted">{prefix}</span>}
        <input {...props} {...f.props} className={cn("control", prefix && "pl-8", className)} />
      </div>
    </Frame>
  );
}
export function TextArea({ name, label, hint, optional, fieldClass, className, ...props }: Shared & Omit<ComponentProps<"textarea">, "name">) {
  const f = useField(name, hint);
  return <Frame id={f.id} label={label} hint={hint} error={f.error} optional={optional} fieldClass={fieldClass}><textarea rows={4} {...props} {...f.props} className={cn("control", className)} /></Frame>;
}
export type Option = { value: string; label: string };
export function Select({ name, label, hint, optional, fieldClass, className, options, placeholder, ...props }: Shared & Omit<ComponentProps<"select">, "name"> & { options: Option[]; placeholder?: string }) {
  const f = useField(name, hint);
  return (
    <Frame id={f.id} label={label} hint={hint} error={f.error} optional={optional} fieldClass={fieldClass}>
      <select {...props} {...f.props} className={cn("control", className)}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </Frame>
  );
}
export function Check({ name, label, hint, ...props }: Shared & Omit<ComponentProps<"input">, "name" | "type">) {
  const f = useField(name, hint);
  return (
    <div>
      <label className="flex min-h-9 items-start gap-3">
        <input type="checkbox" {...props} {...f.props} className="mt-0.5 size-5 shrink-0 accent-[var(--leaf)]" />
        <span><span>{label}</span>{hint && <span id={`${f.id}-h`} className="block text-[0.95rem] text-muted">{hint}</span>}</span>
      </label>
      {f.error && <p id={`${f.id}-e`} className="mt-1 text-[0.95rem] text-danger">{f.error}</p>}
    </div>
  );
}
export function Choices({ name, label, options, defaultValue, onChange }: { name: string; label: string; options: (Option & { hint?: string; disabled?: boolean })[]; defaultValue?: string; onChange?: (value: string) => void }) {
  const { errors } = useFormState();
  return (
    <fieldset>
      <legend className="mb-1.5 font-medium">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <label key={o.value} className={cn("flex items-start gap-3 rounded-lg border border-line bg-surface p-3 has-checked:border-leaf has-checked:ring-1 has-checked:ring-leaf", o.disabled && "opacity-60")}>
            <input type="radio" name={name} value={o.value} disabled={o.disabled} defaultChecked={o.value === defaultValue} onChange={() => onChange?.(o.value)} className="mt-0.5 size-5 shrink-0 accent-[var(--leaf)]" />
            <span><span className="font-medium">{o.label}</span>{o.hint && <span className="block text-[0.95rem] text-muted">{o.hint}</span>}</span>
          </label>
        ))}
      </div>
      {errors[name] && <p className="mt-1 text-[0.95rem] text-danger">{errors[name]}</p>}
    </fieldset>
  );
}
