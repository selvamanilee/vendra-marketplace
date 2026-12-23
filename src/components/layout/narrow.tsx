import type { ReactNode } from "react";
export const Narrow = ({ title, intro, children, footer }: { title: string; intro?: ReactNode; children: ReactNode; footer?: ReactNode }) => (
  <div className="wrap max-w-xl py-10 sm:py-14"><h1 className="text-4xl">{title}</h1>{intro && <p className="mt-3 text-lg text-muted">{intro}</p>}<div className="mt-8">{children}</div>{footer && <div className="mt-8 border-t border-line pt-5">{footer}</div>}</div>
);
