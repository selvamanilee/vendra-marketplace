import { brand } from "@/config/brand";
export function Logo() {
  return (
    <span className="inline-flex items-center gap-2 text-2xl font-extrabold tracking-tight [font-stretch:118%]">
      <svg viewBox="0 0 48 34" aria-hidden className="h-6 w-auto"><path fill="var(--marigold)" fillRule="evenodd" d="M14 2h29a3 3 0 0 1 3 3v24a3 3 0 0 1-3 3H14L2 17zM13 13.2a3.8 3.8 0 1 0 .01 0z" /><path d="m24 10.5 6 13 6-13" fill="none" stroke="var(--on-marigold)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      {brand.name}
    </span>
  );
}
