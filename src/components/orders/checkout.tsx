"use client";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { ApiForm, Field, Submit } from "@/components/ui/form";
import { brand } from "@/config/brand";
import { api } from "@/lib/api-client";
import { formatMoney } from "@/lib/money";
import type { Checkout } from "@/modules/payments/service";

type RazorpayOptions = { key: string; order_id: string; name: string; description: string; prefill: { name: string; email: string; contact: string }; theme: { color: string }; handler: () => void; modal: { ondismiss: () => void } };
type Providers = { Razorpay: new (o: RazorpayOptions) => { open(): void }; Cashfree: (o: { mode: string }) => { checkout(o: { paymentSessionId: string; redirectTarget: string }): Promise<{ error?: { message?: string } }> } };

function loadScript<K extends keyof Providers>(name: K, src: string): Promise<Providers[K]> {
  const get = () => (window as unknown as Partial<Providers>)[name];
  return new Promise((resolve, reject) => {
    if (get()) return resolve(get()!);
    const s = Object.assign(document.createElement("script"), { src, async: true });
    s.onload = () => (get() ? resolve(get()!) : reject(new Error("blocked")));
    s.onerror = () => { s.remove(); reject(new Error("blocked")); };
    document.head.append(s);
  });
}
type Synced = { payment: string; order: string; paymentStatus: string; failureReason: string | null };

/** Opens the provider's checkout. Whatever the browser reports, only the server's answer changes the page. */
export function PayPanel({ orderId, amountMinor, currency, dueAt, needsPhone, autoStart, returning }: { orderId: string; amountMinor: number; currency: string; dueAt: string | null; needsPhone: boolean; autoStart: boolean; returning?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ tone: "info" | "warn" | "danger"; text: string } | null>(null);
  const once = useRef(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const confirm = useCallback(async (paymentId: string) => {
    setBusy(true);
    setNote({ tone: "info", text: "Checking your payment with the provider." });
    for (let i = 0; i < 6 && alive.current; i++) {
      try {
        const r = await api<Synced>("POST", `/payments/${paymentId}/sync`);
        if (r.order !== "AWAITING_PAYMENT" || r.payment === "CAPTURED") { router.replace(`/buyer/orders/${orderId}`); router.refresh(); setNote(null); setBusy(false); return; }
        if (r.failureReason) { setNote({ tone: "danger", text: `The payment did not go through: ${r.failureReason}. Try again or use another method.` }); setBusy(false); return; }
      } catch { /* The next attempt or the webhook settles it. */ }
      await new Promise((f) => setTimeout(f, 2500));
    }
    setNote({ tone: "warn", text: "No payment has reached us yet. If money left your account, wait a few minutes and this page will update. You will not be charged twice for this order." });
    setBusy(false);
  }, [orderId, router]);

  const pay = useCallback(async () => {
    setBusy(true); setNote(null);
    try {
      const c = await api<Checkout>("POST", `/orders/${orderId}/payments`);
      const closed = () => { setBusy(false); void confirm(c.paymentId); };
      if (c.razorpay) {
        const Razorpay = await loadScript("Razorpay", "https://checkout.razorpay.com/v1/checkout.js");
        new Razorpay({ key: c.razorpay.keyId, order_id: c.razorpay.orderId, name: brand.name, description: `Order ${c.orderNumber}`, prefill: { name: c.prefill.name, email: c.prefill.email, contact: c.prefill.phone }, theme: { color: brand.themeColor.light }, handler: closed, modal: { ondismiss: closed } }).open();
      } else if (c.cashfree) {
        const Cashfree = await loadScript("Cashfree", "https://sdk.cashfree.com/js/v3/cashfree.js");
        await Cashfree({ mode: c.cashfree.mode }).checkout({ paymentSessionId: c.cashfree.sessionId, redirectTarget: "_modal" });
        closed();
      }
    } catch (e) {
      const text = (e as Error).message === "blocked" ? "The payment window could not load. Check your connection or ad blocker, then try again." : (e as Error).message;
      setNote({ tone: "danger", text }); setBusy(false);
    }
  }, [orderId, confirm]);

  useEffect(() => {
    if (once.current) return;
    once.current = true;
    setTimeout(() => {
      if (returning) void confirm(returning);
      else if (autoStart && !needsPhone) { router.replace(`/buyer/orders/${orderId}`); void pay(); }
    }, 0);
  }, [returning, autoStart, needsPhone, confirm, pay, router, orderId]);

  return (
    <section aria-label="Payment" className="mb-6 rounded-xl border-2 border-marigold bg-surface p-5">
      <h2 className="text-xl">Pay {formatMoney(amountMinor, currency)}</h2>
      {dueAt && <Countdown until={dueAt} />}
      {needsPhone ? (
        <PhoneForm />
      ) : <Button size="lg" className="mt-4" busy={busy} onClick={pay}>Pay now</Button>}
      <div aria-live="polite">{note && <Notice tone={note.tone} className="mt-4">{note.text}</Notice>}</div>
      <p className="mt-3 text-[0.95rem] text-muted">A licensed payment provider takes the payment and settles it to the seller. We never see your card or UPI details.</p>
    </section>
  );
}
function PhoneForm() {
  return <ApiForm action="/me" method="PATCH" className="mt-4 max-w-sm" success="Number saved"><Field name="name" label="Full name" autoComplete="name" /><Field name="phone" label="Mobile number" type="tel" autoComplete="tel-national" hint="The payment provider needs it for your receipt." /><Submit>Save and continue</Submit></ApiForm>;
}
function Countdown({ until }: { until: string }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(until).getTime() - Date.now()));
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [until]);
  const over = left === 0;
  useEffect(() => { if (over) router.refresh(); }, [over, router]);
  if (left === null) return <p className="mt-1 text-muted">We are holding the item for you.</p>;
  const m = Math.floor(left / 60_000);
  return <p className="mt-1 tabular text-muted">{over ? "The time to pay is over." : <>The item is held for you for {m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m}:${String(Math.floor(left / 1000) % 60).padStart(2, "0")}`}.</>}</p>;
}
