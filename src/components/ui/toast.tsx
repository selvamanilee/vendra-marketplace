"use client";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { cn } from "@/lib/format";

type Toast = { id: number; text: string; tone: "good" | "bad" };
const EVENT = "app:toast";
export const toast = (text: string, tone: Toast["tone"] = "good") => window.dispatchEvent(new CustomEvent(EVENT, { detail: { id: Date.now() + Math.random(), text, tone } }));

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    const add = (e: Event) => {
      const t = (e as CustomEvent<Toast>).detail;
      setItems((all) => [...all.slice(-2), t]);
      setTimeout(() => setItems((all) => all.filter((x) => x.id !== t.id)), t.tone === "bad" ? 7000 : 4000);
    };
    window.addEventListener(EVENT, add);
    return () => window.removeEventListener(EVENT, add);
  }, []);
  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4 md:bottom-6">
      <AnimatePresence>
        {items.map((t) => (
          <motion.p key={t.id} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.2 }}
            className={cn("pointer-events-auto max-w-md rounded-lg px-4 py-3 font-medium shadow-lg", t.tone === "good" ? "bg-ink text-ground" : "bg-danger-soft text-danger ring-1 ring-danger/40")}>
            {t.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}
