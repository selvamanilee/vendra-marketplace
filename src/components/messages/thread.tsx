"use client";
import { motion } from "motion/react";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ReportButton } from "@/components/listings/extras";
import { ActionButton } from "@/components/ui/action";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/display";
import { api } from "@/lib/api-client";
import { cn, formatDateTime } from "@/lib/format";

type Message = { id: string; body: string; createdAt: string; mine: boolean };

/** Polls while the tab is visible, and backs off when nothing is happening. */
export function Thread({ id, initial, other, otherId, blocked }: { id: string; initial: Message[]; other: string; otherId: string; blocked: boolean }) {
  const [messages, setMessages] = useState(initial);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const latest = useRef(initial.at(-1)?.createdAt);
  const add = useCallback((more: Message[]) => {
    if (!more.length) return;
    latest.current = more.at(-1)!.createdAt;
    setMessages((old) => { const known = new Set(old.map((m) => m.id)); return [...old, ...more.filter((m) => !known.has(m.id))]; });
  }, []);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let quiet = 0;
    let live = true;
    const poll = async () => {
      if (document.visibilityState === "visible") {
        try {
          const more = await api<Message[]>("GET", `/conversations/${id}/messages${latest.current ? `?after=${encodeURIComponent(latest.current)}` : ""}`);
          if (!live) return;
          quiet = more.some((m) => !m.mine) ? 0 : quiet + 1;
          add(more);
        } catch { quiet++; }
      }
      if (live) timer = setTimeout(poll, Math.min(4000 + quiet * 1000, 20_000));
    };
    timer = setTimeout(poll, 3000);
    const wake = () => { if (document.visibilityState === "visible") { quiet = 0; clearTimeout(timer); void poll(); } };
    document.addEventListener("visibilitychange", wake);
    return () => { live = false; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); };
  }, [id, add]);
  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [messages.length]);
  async function send(e?: FormEvent) {
    e?.preventDefault();
    if (!draft.trim() || busy) return;
    setBusy(true); setError(null);
    // Not moved forward by our own message: a reply that arrived a moment earlier must still be fetched.
    try { const m = await api<Message>("POST", `/conversations/${id}/messages`, { body: { body: draft } }); setMessages((old) => (old.some((x) => x.id === m.id) ? old : [...old, m])); setDraft(""); } catch (err) { setError((err as Error).message); }
    setBusy(false);
  }
  return (
    <div className="flex flex-col rounded-xl border border-line bg-surface">
      <div ref={box} role="log" aria-label={`Messages with ${other}`} tabIndex={0} className="flex h-[52dvh] min-h-72 flex-col gap-2.5 overflow-y-auto p-4">
        {messages.map((m) => (
          <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={cn("max-w-[82%]", m.mine ? "self-end" : "self-start")}>
            <p className={cn("rounded-2xl px-4 py-2 break-words whitespace-pre-line", m.mine ? "rounded-br-sm bg-leaf text-on-leaf" : "rounded-bl-sm bg-sunken")}><span className="sr-only">{m.mine ? "You" : other}: </span>{m.body}</p>
            <div className={cn("mt-0.5 flex items-center gap-2 text-sm text-muted", m.mine && "justify-end")}><time dateTime={m.createdAt} suppressHydrationWarning>{formatDateTime(m.createdAt)}</time>{!m.mine && <ReportButton target="MESSAGE" targetId={m.id} what="message" />}</div>
          </motion.div>
        ))}
      </div>
      {blocked ? <Notice tone="warn" className="m-4 flex flex-wrap items-center justify-between gap-3"><span>You blocked {other}.</span><ActionButton size="sm" variant="secondary" path={`/blocks/${otherId}`} method="DELETE">Unblock</ActionButton></Notice> : (
        <form onSubmit={send} className="border-t border-line p-3">
          <div className="flex items-end gap-2"><textarea aria-label="Write a message" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e: KeyboardEvent) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} rows={2} maxLength={2000} placeholder="Write a message" className="control resize-none" /><Button type="submit" busy={busy} disabled={!draft.trim()}>Send</Button></div>
          {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
        </form>
      )}
    </div>
  );
}
