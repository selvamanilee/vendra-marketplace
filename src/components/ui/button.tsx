import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/format";

type Variant = "primary" | "secondary" | "quiet" | "danger" | "marigold";
const base = "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors duration-150 disabled:opacity-55 aria-disabled:opacity-55 text-center";
const sizes = { md: "min-h-11 px-4 py-2", sm: "min-h-9 px-3 py-1 text-[0.95rem]", lg: "min-h-13 px-6 py-3 text-lg" };
const variants: Record<Variant, string> = {
  primary: "bg-leaf text-on-leaf hover:bg-leaf-hover",
  secondary: "border border-muted/60 bg-surface text-ink hover:bg-sunken",
  quiet: "text-link hover:bg-sunken",
  danger: "border border-danger/60 bg-surface text-danger hover:bg-danger-soft",
  marigold: "bg-marigold text-on-marigold hover:brightness-95",
};
export type ButtonStyle = { variant?: Variant; size?: keyof typeof sizes };
export const buttonClass = ({ variant = "primary", size = "md" }: ButtonStyle = {}, extra?: string) => cn(base, sizes[size], variants[variant], extra);

export function Button({ variant, size, className, busy, children, ...props }: ComponentProps<"button"> & ButtonStyle & { busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={props.disabled || busy} aria-busy={busy || undefined} className={buttonClass({ variant, size }, className)}>
      {busy && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />}
      {children}
    </button>
  );
}

export function LinkButton({ variant, size, className, children, ...props }: ComponentProps<typeof Link> & ButtonStyle & { children: ReactNode }) {
  return <Link {...props} className={buttonClass({ variant, size }, className)}>{children}</Link>;
}
