"use client";
import { Heart } from "lucide-react";
import { motion } from "motion/react";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/format";

/** Updates at once and puts the heart back if the server disagrees. */
export function SaveButton({ listingId, saved: initial, signedIn, title, className, withLabel }: { listingId: string; saved: boolean; signedIn: boolean; title: string; className?: string; withLabel?: boolean }) {
  const [saved, setSaved] = useState(initial);
  const router = useRouter();
  const path = usePathname();
  async function toggle() {
    if (!signedIn) return router.push(`/login?next=${encodeURIComponent(path)}`);
    const next = !saved;
    setSaved(next);
    try {
      await api(next ? "PUT" : "DELETE", `/wishlist/${listingId}`);
      router.refresh();
    } catch (e) {
      setSaved(!next);
      toast((e as Error).message, "bad");
    }
  }
  return (
    <button type="button" onClick={toggle} aria-pressed={saved} aria-label={withLabel ? undefined : `Save ${title}`}
      className={cn("inline-flex min-h-11 min-w-11 items-center justify-center gap-2 bg-surface font-semibold hover:bg-sunken", withLabel ? "rounded-lg border border-muted/60 px-4" : "rounded-full", className)}>
      <motion.span key={String(saved)} initial={saved === initial ? false : { scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}><Heart aria-hidden className={cn("size-5", saved && "fill-rani text-rani")} /></motion.span>
      {withLabel && (saved ? "Saved" : "Save")}
    </button>
  );
}
