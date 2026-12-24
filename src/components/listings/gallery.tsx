"use client";
import { ChevronLeft, ChevronRight, Play, Rotate3d } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import { useState, type KeyboardEvent } from "react";
import type { MediaView } from "@/generated/prisma/enums";
import { cn } from "@/lib/format";
import { VIEW_LABELS, type Mark } from "@/modules/media/domain";
import { markClass, MarkedPhoto, markStyle, type Picture } from "./marked-photo";
import { SpinViewer } from "./spin-viewer";

type Item = Picture & { id: string; kind: "IMAGE" | "VIDEO"; view: MediaView | null; marks: Mark[]; credit: string | null };
type Slide = (Item & { type: "photo" | "video" }) | { type: "spin"; id: "spin"; url: string; frames: string[] };

/** Swipe, arrow keys, buttons or thumbnails. A 360° view is one slide, and marked damage is also listed in words. */
export function Gallery({ items, title }: { items: Item[]; title: string }) {
  const [[at, dir], set] = useState<[number, number]>([0, 0]);
  const frames = items.filter((i) => i.view === "SPIN").map((i) => i.url);
  const slides: Slide[] = items.filter((i) => i.view !== "SPIN").map((i) => ({ ...i, type: i.kind === "VIDEO" ? "video" : "photo" }));
  // Second place, so that people notice it.
  if (frames.length) slides.splice(1, 0, { type: "spin", id: "spin", url: frames[0]!, frames });
  if (!slides.length) return <div className="grid aspect-[4/3] place-items-center rounded-xl bg-sunken text-muted">No photos</div>;
  const show = (i: number) => set([i, i > at ? 1 : -1]);
  const go = (d: number) => set([(at + d + slides.length) % slides.length, d]);
  const slide = slides[at]!;
  const many = slides.length > 1;
  const arrow = "absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full border border-line bg-surface/90 hover:bg-surface";
  const label = slide.type === "spin" ? VIEW_LABELS.SPIN : slide.type === "photo" && slide.view ? VIEW_LABELS[slide.view] : null;
  const damage = slides.flatMap((s, i) => (s.type === "photo" && s.marks.length ? [{ i, marks: s.marks }] : []));
  const name = (s: Slide, i: number) => s.type === "spin" ? "360° view" : s.type === "video" ? "video" : `photo ${i + 1}${s.view ? `, ${VIEW_LABELS[s.view].toLowerCase()}` : ""}`;
  return (
    <div onKeyDown={(e: KeyboardEvent) => { if (!many || e.target instanceof HTMLVideoElement || e.target instanceof HTMLInputElement) return; if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}>
      <div role="group" aria-roledescription="carousel" aria-label={`Photos of ${title}`} className="relative aspect-[4/3] overflow-hidden rounded-xl bg-sunken">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div key={slide.id} custom={dir} className="absolute inset-0"
            variants={{ in: (d: number) => ({ x: d * 60, opacity: 0 }), on: { x: 0, opacity: 1 }, out: (d: number) => ({ x: d * -60, opacity: 0 }) }} initial="in" animate="on" exit="out" transition={{ duration: 0.25, ease: "easeOut" }}
            {...(many && slide.type === "photo" && { drag: "x" as const, dragConstraints: { left: 0, right: 0 }, dragElastic: 0.4, onDragEnd: (_: unknown, i: { offset: { x: number } }) => { if (Math.abs(i.offset.x) > 60) go(i.offset.x < 0 ? 1 : -1); } })}>
            {slide.type === "spin" ? <SpinViewer frames={slide.frames} title={title} />
              : slide.type === "video" ? <video src={slide.url} controls playsInline preload="metadata" className="size-full object-contain" aria-label={`Video of ${title}`} />
              : <MarkedPhoto photo={slide} preload={at === 0} alt={`${title}, ${name(slide, at)} of ${slides.length}`}>{slide.marks.map((m, i) => <span key={i} title={m.note} className={cn(markClass, "pointer-events-none")} style={markStyle(m)}><span className="sr-only">Damage </span>{i + 1}</span>)}</MarkedPhoto>}
          </motion.div>
        </AnimatePresence>
        {label && <span className="absolute top-3 left-3 z-10 rounded border border-line bg-surface/95 px-2.5 py-1 font-medium">{label}</span>}
        {many && <>
          <button type="button" aria-label="Previous photo" className={cn(arrow, "left-3")} onClick={() => go(-1)}><ChevronLeft aria-hidden className="size-5" /></button>
          <button type="button" aria-label="Next photo" className={cn(arrow, "right-3")} onClick={() => go(1)}><ChevronRight aria-hidden className="size-5" /></button>
          <span aria-live="polite" className="absolute top-3 right-3 z-10 rounded border border-line bg-surface/90 px-2 py-0.5 tabular"><span className="sr-only">Photo </span>{at + 1} / {slides.length}</span>
        </>}
      </div>
      {many && (
        <ul className="mt-3 flex gap-2.5 overflow-x-auto p-1">
          {slides.map((s, i) => (
            <li key={s.id}><button type="button" aria-label={`Show ${name(s, i)}`} aria-current={i === at} onClick={() => show(i)} className={cn("relative grid size-18 place-items-center overflow-hidden rounded-lg bg-sunken", i === at && "ring-3 ring-marigold")}>
              {s.type === "video" ? <Play aria-hidden className="size-6" /> : <Image src={s.url} alt="" fill sizes="80px" className="object-cover" />}
              {s.type === "spin" && <span className="absolute inset-0 grid place-items-center bg-black/45 text-white"><Rotate3d aria-hidden className="size-7" /></span>}</button></li>
          ))}
        </ul>
      )}
      {slide.type === "photo" && slide.credit && <p className="mt-2 text-sm text-muted">Photo: {slide.credit}</p>}
      {damage.length > 0 && (
        <section aria-label="Damage" className="mt-5 rounded-xl border border-line p-4">
          <h2 className="text-lg">Damage the seller has marked</h2>
          <ul className="mt-2 grid gap-1.5">{damage.flatMap(({ i, marks }) => marks.map((m, n) => <li key={`${i}-${n}`} className="flex flex-wrap items-baseline gap-x-3"><span>{n + 1}. {m.note}</span><button type="button" className="text-link underline" onClick={() => show(i)}>Show on photo {i + 1}</button></li>))}</ul>
        </section>
      )}
    </div>
  );
}
