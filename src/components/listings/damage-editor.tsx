"use client";
import { Plus, Trash2 } from "lucide-react";
import type { KeyboardEvent, MouseEvent } from "react";
import { Button } from "@/components/ui/button";
import { MEDIA_LIMITS, type Mark } from "@/modules/media/domain";
import { markClass, MarkedPhoto, markStyle, type Picture } from "./marked-photo";

const inside = (n: number) => Math.min(1, Math.max(0, Math.round(n * 1000) / 1000));

/** Tap the photo to point at damage, then say what it is. Marks can also be added and moved from the keyboard. */
export function DamageEditor({ photo, marks, number, onChange }: { photo: Picture; marks: Mark[]; number: number; onChange: (marks: Mark[]) => void }) {
  const full = marks.length >= MEDIA_LIMITS.marksPerPhoto;
  const add = (x: number, y: number) => { if (!full) onChange([...marks, { x: inside(x), y: inside(y), note: "" }]); };
  const change = (i: number, part: Partial<Mark>) => onChange(marks.map((m, n) => (n === i ? { ...m, ...part } : m)));
  const point = (e: MouseEvent<HTMLDivElement>) => { const b = e.currentTarget.getBoundingClientRect(); add((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
  const nudge = (i: number) => (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
    if (!step) return;
    e.preventDefault();
    change(i, { x: inside(marks[i]!.x + step[0]!), y: inside(marks[i]!.y + step[1]!) });
  };
  return (
    <section aria-label={`Damage on photo ${number}`} className="mt-4 grid gap-4 rounded-xl border border-line p-4 sm:grid-cols-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-sunken">
        <MarkedPhoto photo={photo} alt={`Photo ${number}, enlarged`}>
          <div className="absolute inset-0 cursor-crosshair" onClick={point} />
          {marks.map((m, i) => <button key={i} type="button" aria-label={`Mark ${i + 1}. Use the arrow keys to move it.`} onKeyDown={nudge(i)} className={markClass} style={markStyle(m)}>{i + 1}</button>)}
        </MarkedPhoto>
      </div>
      <div className="grid content-start gap-3">
        <p className="text-muted">Tap each damaged place on photo {number}, then describe it. Buyers see your marks.</p>
        {marks.map((m, i) => (
          <div key={i} className="flex items-end gap-2">
            <label className="grid grow gap-1"><span className="font-medium">Damage {i + 1}</span><input className="control" value={m.note} maxLength={120} placeholder="Scratch, 2 cm long" onChange={(e) => change(i, { note: e.target.value })} /></label>
            <button type="button" aria-label={`Remove mark ${i + 1}`} onClick={() => onChange(marks.filter((_, n) => n !== i))} className="grid size-11 place-items-center rounded-lg text-danger hover:bg-sunken"><Trash2 aria-hidden className="size-5" /></button>
          </div>
        ))}
        {!full && <Button type="button" variant="secondary" size="sm" className="justify-self-start" onClick={() => add(0.5, 0.5)}><Plus aria-hidden className="size-4" />Add a mark</Button>}
      </div>
    </section>
  );
}
