import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/layout/logo";
import { HeaderActions, MobileTabs, type NavUser } from "@/components/layout/nav";
import { RegisterServiceWorker } from "@/components/layout/pwa";
import { SearchBox } from "@/components/layout/search-box";
import { ThemeToggle, themeScript } from "@/components/layout/theme";
import { MotionProvider } from "@/components/layout/motion-provider";
import { LinkButton } from "@/components/ui/button";
import { Toaster } from "@/components/ui/toast";
import { brand } from "@/config/brand";
import { appUrl } from "@/config/env";
import { getActor } from "@/lib/session";
import { can } from "@/modules/identity/domain";
import { getUnreadCounts } from "@/modules/notifications/service";
import { POLICY_LABELS, policySlug } from "@/modules/policies/domain";
import { getSetting } from "@/modules/settings/service";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(appUrl()), title: { default: `${brand.name}: ${brand.tagline}`, template: `%s | ${brand.name}` }, description: brand.description, applicationName: brand.name,
    icons: { icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-180.png" },
    openGraph: { siteName: brand.name, type: "website", locale: "en_IN" }, appleWebApp: { capable: true, title: brand.name },
  };
}
export const viewport: Viewport = {
  width: "device-width", initialScale: 1, viewportFit: "cover",
  themeColor: [{ media: "(prefers-color-scheme: light)", color: brand.themeColor.light }, { media: "(prefers-color-scheme: dark)", color: brand.themeColor.dark }],
};

async function navUser(): Promise<NavUser | null> {
  const actor = await getActor();
  if (!actor) return null;
  const seller = can(actor, "seller:portal");
  const portals = [
    ...(can(actor, "admin:portal") ? [{ href: "/admin", label: "Administration" }] : []),
    ...(seller ? [{ href: "/seller", label: "Selling" }] : []),
    ...(can(actor, "buyer:portal") ? [{ href: "/buyer", label: "Buying" }] : []),
    { href: "/account", label: "Account settings" },
  ];
  return { name: actor.name, portals, messagesHref: seller ? "/seller/messages" : "/buyer/messages", sellHref: seller ? "/seller/listings/new" : "/register/seller", unread: await getUnreadCounts(actor.id) };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [nonce, user, business] = [(await headers()).get("x-nonce") ?? undefined, await navUser(), await getSetting("business")];
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head><script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="flex min-h-dvh flex-col pb-15 md:pb-0">
        <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded-lg bg-ink px-4 py-2 text-ground focus:translate-y-0">Skip to content</a>
        <header className="sticky top-0 z-30 border-b border-line bg-surface">
          <div className="wrap flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
            <Link href="/" aria-label={`${brand.name} home`} className="mr-auto md:mr-0"><Logo /></Link>
            <div className="header-search order-last w-full md:order-none md:mx-2 md:w-auto md:max-w-xl md:flex-1"><SearchBox /></div>
            <div className="flex items-center gap-1 md:ml-auto">
              <ThemeToggle />
              {user ? <HeaderActions user={user} /> : <LinkButton href="/login" variant="quiet">Sign in</LinkButton>}
              <LinkButton href={user?.sellHref ?? "/register/seller"} variant="marigold" className="ml-1 max-md:hidden">Sell</LinkButton>
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 outline-none"><MotionProvider nonce={nonce}>{children}</MotionProvider></main>
        <footer className="mt-16 border-t border-line bg-surface">
          <div className="wrap grid gap-8 py-10 sm:grid-cols-[1.4fr_1fr_1fr]">
            <div><Logo /><p className="mt-3 max-w-[38ch] text-muted">{brand.tagline}.</p></div>
            <FooterList title="Help" links={[["File a complaint", "/help/complaint"], ["Track a complaint", "/help/track"], ["Grievance officer", "/legal/grievance"], [`Email ${brand.supportEmail}`, `mailto:${brand.supportEmail}`]]} />
            <FooterList title="Legal" links={(["TERMS", "PRIVACY", "REFUND", "SELLER_AGREEMENT", "PROHIBITED_ITEMS", "COOKIES"] as const).map((t) => [POLICY_LABELS[t], `/legal/${policySlug(t)}`])} />
          </div>
          <div className="wrap border-t border-line py-5 text-[0.95rem] text-muted">
            {[business.legalName || brand.name, business.registrationNumber, business.registeredAddress].filter(Boolean).join(", ")}
          </div>
        </footer>
        <MobileTabs user={user} />
        <Toaster />
        <RegisterServiceWorker />
      </body>
    </html>
  );
}

function FooterList({ title, links }: { title: string; links: [string, string][] }) {
  return <div><h2 className="text-base">{title}</h2><ul className="mt-2">{links.map(([label, href]) => <li key={href}><Link href={href} className="inline-block py-1.5 text-muted hover:text-ink hover:underline">{label}</Link></li>)}</ul></div>;
}
