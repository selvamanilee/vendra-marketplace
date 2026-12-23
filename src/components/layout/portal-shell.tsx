import type { ReactNode } from "react";
import { PortalNav } from "./nav";

export function PortalShell({ name, items, notice, children }: { name: string; items: { href: string; label: string; count?: number }[]; notice?: ReactNode; children: ReactNode }) {
  return (
    <div className="wrap grid gap-x-10 gap-y-5 py-6 lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-9">
      <aside className="min-w-0 lg:sticky lg:top-24 lg:self-start">
        <p className="mb-3 px-3.5 text-lg font-bold max-lg:sr-only">{name}</p>
        <PortalNav label={name} items={items} />
      </aside>
      <div className="min-w-0">{notice}{children}</div>
    </div>
  );
}
