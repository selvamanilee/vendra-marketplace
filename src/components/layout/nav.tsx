"use client";
import { Bell, ChevronDown, Heart, Home, LogOut, MessageCircle, Plus, Search, User } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/format";

export type NavUser = { name: string; portals: { href: string; label: string }[]; messagesHref: string; sellHref: string; unread: { notifications: number; messages: number } };

/** Clears the session, then reloads so that no personal data stays in memory. */
export const leave = () => signOut({ redirect: false }).then(() => location.assign("/"));

function Count({ n, label }: { n: number; label: string }) {
  if (!n) return null;
  return <span className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-rani px-1 text-xs font-bold text-white tabular dark:text-[#3a0a1c]"><span className="sr-only">{label}: </span>{n > 99 ? "99+" : n}</span>;
}

export function HeaderActions({ user }: { user: NavUser }) {
  const path = usePathname();
  const router = useRouter();
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (menu.current) menu.current.open = false; }, [path]);
  useEffect(() => {
    const close = (e: Event) => { if (menu.current?.open && !menu.current.contains(e.target as Node)) menu.current.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape" && menu.current?.open) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } };
    // Keeps the counters current without a socket.
    const refresh = () => document.visibilityState === "visible" && router.refresh();
    document.addEventListener("click", close); document.addEventListener("keydown", esc); document.addEventListener("visibilitychange", refresh);
    return () => { document.removeEventListener("click", close); document.removeEventListener("keydown", esc); document.removeEventListener("visibilitychange", refresh); };
  }, [router]);
  const icon = "relative grid size-11 place-items-center rounded-lg hover:bg-sunken";
  return (
    <>
      <Link href="/buyer/wishlist" aria-label="Saved items" className={cn(icon, "max-lg:hidden")}><Heart aria-hidden className="size-5" /></Link>
      <Link href={user.messagesHref} className={cn(icon, "max-md:hidden")}><MessageCircle aria-hidden className="size-5" /><span className="sr-only">Messages</span><Count n={user.unread.messages} label="Unread" /></Link>
      <Link href="/account/notifications" className={icon}><Bell aria-hidden className="size-5" /><span className="sr-only">Notifications</span><Count n={user.unread.notifications} label="Unread" /></Link>
      <details ref={menu} className="relative">
        <summary className="flex min-h-11 list-none items-center gap-1 rounded-lg px-2 font-medium hover:bg-sunken [&::-webkit-details-marker]:hidden"><User aria-hidden className="size-5 sm:hidden" /><span className="max-w-28 truncate max-sm:sr-only">{user.name.split(" ")[0]}</span><ChevronDown aria-hidden className="size-4 text-muted" /></summary>
        <motion.nav aria-label="Account" initial={{ opacity: 0, y: -6 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }} className="absolute right-0 z-40 mt-2 w-60 rounded-xl border border-line bg-surface p-1.5 shadow-xl">
          {user.portals.map((p) => <Link key={p.href} href={p.href} className="block rounded-lg px-3 py-2.5 hover:bg-sunken">{p.label}</Link>)}
          <button type="button" onClick={leave} className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left hover:bg-sunken"><LogOut aria-hidden className="size-4" /> Sign out</button>
        </motion.nav>
      </details>
    </>
  );
}

/** Bottom tab bar on phones. The active marker slides between tabs. */
export function MobileTabs({ user }: { user: NavUser | null }) {
  const path = usePathname();
  const tabs = [
    { href: "/", label: "Home", icon: Home, on: path === "/" }, { href: "/search", label: "Search", icon: Search, on: path.startsWith("/search") || path.startsWith("/l/") },
    { href: user?.sellHref ?? "/register/seller", label: "Sell", icon: Plus, on: path.startsWith("/seller/listings/new") },
    { href: user?.messagesHref ?? "/login?next=/buyer/messages", label: "Messages", icon: MessageCircle, on: path.includes("/messages"), n: user?.unread.messages },
    { href: user ? (user.portals[0]?.href ?? "/account") : "/login", label: user ? "You" : "Sign in", icon: User, on: /^\/(buyer|seller|account|login|admin)/.test(path) && !path.includes("/messages") && !path.startsWith("/seller/listings/new") },
  ];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
      {tabs.map(({ href, label, icon: Icon, on, n }) => (
        <Link key={label} href={href} aria-current={on ? "page" : undefined} className={cn("relative flex min-h-15 flex-col items-center justify-center gap-0.5 text-[0.85rem]", on ? "font-semibold text-link" : "text-muted")}>
          {on && <motion.span layoutId="tab" className="absolute inset-x-4 top-0 h-[3px] rounded-b bg-marigold" transition={{ duration: 0.22, ease: "easeOut" }} />}
          <span className="relative"><Icon aria-hidden className="size-[1.35rem]" />{n ? <Count n={n} label="Unread" /> : null}</span>{label}
        </Link>
      ))}
    </nav>
  );
}

export function PortalNav({ items, label }: { label: string; items: { href: string; label: string; count?: number }[] }) {
  const path = usePathname();
  const active = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => path === i.href || path.startsWith(`${i.href}/`))?.href;
  const bar = useRef<HTMLElement>(null);
  useEffect(() => {
    // On phones the menu scrolls sideways; bring the current page's tab into view without moving the page.
    const [nav, tab] = [bar.current, bar.current?.querySelector<HTMLElement>("[aria-current]")];
    if (nav && tab) nav.scrollLeft = tab.offsetLeft - (nav.clientWidth - tab.offsetWidth) / 2;
  }, [active]);
  return (
    <nav ref={bar} aria-label={label} className="relative -mx-4 flex gap-1 overflow-x-auto px-4 py-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
      {items.map((i) => {
        const on = i.href === active;
        return (
          <Link key={i.href} href={i.href} aria-current={on ? "page" : undefined} className={cn("relative flex min-h-11 items-center justify-between gap-3 rounded-lg px-3.5 font-medium whitespace-nowrap", on ? "text-on-leaf" : "text-muted hover:bg-sunken hover:text-ink")}>
            {on && <motion.span layoutId={`portal-${label}`} className="absolute inset-0 rounded-lg bg-leaf" transition={{ duration: 0.2, ease: "easeOut" }} />}
            <span className="relative">{i.label}</span>
            {i.count ? <span className={cn("relative rounded-full px-2 text-sm tabular", on ? "bg-on-leaf/20" : "bg-warn-soft text-warn")}>{i.count}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}
