"use client";
import { ChevronLeft, ChevronRight, Play } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState, type KeyboardEvent } from "react";
import { cn } from "@/lib/format";

type Item = { id: string; kind: "IMAGE" | "VIDEO"; url: string };

/** Swipe, arrow keys, buttons or thumbnails. */
export function Gallery({ items, title }: { items: Item[]; title: string }) {
  const [[at, dir], set] = useState<[number, number]>([0, 0]);
  if (!items.length) return <div className="grid aspect-[4/3] place-items-center rounded-xl bg-sunken text-muted">No photos</div>;
  const go = (d: number) => set([(at + d + items.length) % items.length, d]);
  const item = items[at]!;
  const many = items.length > 1;
  const arrow = "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-surface/90 hover:bg-surface";
  return (
    <div onKeyDown={(e: KeyboardEvent) => { if (!many || e.target instanceof HTMLVideoElement) return; if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
      <div role="group" aria-roledescription="carousel" aria-label={`Photos of ${title}`} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-sunken">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div key={item.id} custom={dir} className="absolute inset-0"
            variants={{ in: (d: number) => ({ x: d * 60, opacity: 0 }), on: { x: 0, opacity: 1 }, out: (d: number) => ({ x: d * -60, opacity: 0 }) }} initial="in" animate="on" exit="out" transition={{ duration: 0.25, ease: "easeOut" }}
            {...(many && item.kind === "IMAGE" && { drag: "x" as const, dragConstraints: { left: 0, right: 0 }, dragElastic: 0.4, onDragEnd: (_: unknown, i: { offset: { x: number } }) => { if (Math.abs(i.offset.x) > 60) go(i.offset.x < 0 ? 1 : -1); } })}>
            {item.kind === "VIDEO" ? <video src={item.url} controls playsInline preload="metadata" className="size-full object-contain" aria-label={`Video of ${title}`} />
              : <Image src={item.url} alt={`${title}, photo ${at + 1} of ${items.length}`} fill preload={at === 0} draggable={false} sizes="(max-width: 1024px) 100vw, 720px" className="object-contain" />}
          </motion.div>
        </AnimatePresence>
        {many && <>
          <button type="button" aria-label="Previous photo" className={cn(arrow, "left-3")} onClick={() => go(-1)}><ChevronLeft aria-hidden className="size-5" /></button>
          <button type="button" aria-label="Next photo" className={cn(arrow, "right-3")} onClick={() => go(1)}><ChevronRight aria-hidden className="size-5" /></button>
          <span aria-live="polite" className="absolute right-3 bottom-3 rounded bg-surface/90 px-2 py-0.5 tabular"><span className="sr-only">Photo </span>{at + 1} / {items.length}</span>
        </>}
      </div>
      {many && (
        <ul className="mt-3 flex gap-2.5 overflow-x-auto p-1">
          {items.map((m, i) => (
            <li key={m.id}><button type="button" aria-label={`Show ${m.kind === "VIDEO" ? "video" : `photo ${i + 1}`}`} aria-current={i === at} onClick={() => set([i, i > at ? 1 : -1])} className={cn("relative grid size-18 place-items-center overflow-hidden rounded-lg bg-sunken", i === at && "ring-3 ring-marigold")}>
              {m.kind === "VIDEO" ? <Play aria-hidden className="size-6" /> : <Image src={m.url} alt="" fill sizes="80px" className="object-cover" />}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
