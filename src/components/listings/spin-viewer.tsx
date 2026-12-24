"use client";
import { Rotate3d } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";

/** Turns an item by dragging, or with the slider, which also works from the keyboard. */
export function SpinViewer({ frames, title }: { frames: string[]; title: string }) {
  const [at, setAt] = useState(0);
  const [loaded, setLoaded] = useState(0);
  const drag = useRef<{ x: number; at: number } | null>(null);
  const key = frames.join("|");
  useEffect(() => {
    let live = true;
    const images = key.split("|").map((src) => { const i = new window.Image(); i.onload = i.onerror = () => { if (live) setLoaded((n) => n + 1); }; i.src = src; return i; });
    return () => { live = false; images.forEach((i) => { i.onload = i.onerror = null; }); };
  }, [key]);
  const wrap = (n: number) => ((n % frames.length) + frames.length) % frames.length;
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setAt(wrap(drag.current.at + Math.round(((e.clientX - drag.current.x) / e.currentTarget.clientWidth) * frames.length)));
  };
  const ready = loaded >= frames.length;
  return (
    <div className="absolute inset-0 cursor-grab touch-pan-y select-none active:cursor-grabbing"
      onPointerDown={(e) => { if ((e.target as Element).closest("input")) return; drag.current = { x: e.clientX, at }; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={move} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      {/* Frames are already small, and swapping them must be instant. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={frames[at]} alt={`${title}, turned ${Math.round((at / frames.length) * 360)} degrees`} draggable={false} className="absolute inset-x-0 top-0 h-[calc(100%-3.5rem)] w-full object-contain" />
      <div className="absolute inset-x-4 bottom-2 mx-auto flex max-w-sm items-center gap-3 rounded-lg border border-line bg-surface/95 px-3 py-2">
        <Rotate3d aria-hidden className="size-5 shrink-0" />
        <input type="range" min={0} max={frames.length - 1} value={at} onChange={(e) => setAt(Number(e.target.value))} aria-label={`Turn ${title}`} aria-valuetext={`${Math.round((at / frames.length) * 360)} degrees`} className="w-full accent-[var(--leaf)]" />
        <span className="shrink-0 text-sm text-muted" aria-live="polite">{ready ? "Drag to turn" : "Loading"}</span>
      </div>
    </div>
  );
}
