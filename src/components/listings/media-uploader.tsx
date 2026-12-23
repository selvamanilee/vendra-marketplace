"use client";
import { ArrowLeft, ArrowRight, ImagePlus, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useId, useRef, useState, type DragEvent } from "react";
import { useFormState } from "@/components/ui/form";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/format";
import { MEDIA_LIMITS, VIDEO_TYPES, type VideoType } from "@/modules/media/domain";

export type Uploaded = { id: string; kind: "IMAGE" | "VIDEO"; url: string };

/** Shrinks a photo in the browser. This keeps uploads fast on phones and under the server's request limit. */
async function shrink(file: File): Promise<File> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new Error(`“${file.name}” is not a photo this browser can read. Use a JPEG or PNG.`); }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#fff"; context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error(`“${file.name}” could not be prepared. Try another photo.`);
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

async function send(file: File, actorId: string, direct: boolean): Promise<Uploaded> {
  if (file.type.startsWith("video/")) {
    const ext = VIDEO_TYPES[file.type as VideoType];
    if (!ext) throw new Error("Use an MP4, WebM or MOV video.");
    if (file.size > MEDIA_LIMITS.videoBytes) throw new Error("Videos can be up to 50 MB.");
    if (direct) {
      const { upload } = await import("@vercel/blob/client");
      const blob = await upload(`videos/${actorId}/${crypto.randomUUID()}.${ext}`, file, { access: "public", handleUploadUrl: "/api/v1/media/video-token", contentType: file.type });
      return api("POST", "/media/videos", { body: { url: blob.url } });
    }
  } else file = await shrink(file);
  const form = new FormData();
  form.set("file", file);
  return api("POST", "/media", { body: form });
}

export function MediaUploader({ items, onChange, actorId, direct }: { items: Uploaded[]; onChange: (next: (old: Uploaded[]) => Uploaded[]) => void; actorId: string; direct: boolean }) {
  const { errors, clear } = useFormState();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  async function add(files: File[]) {
    setProblems([]); clear("mediaIds");
    let photos = MEDIA_LIMITS.imagesPerListing - items.filter((i) => i.kind === "IMAGE").length;
    let videos = MEDIA_LIMITS.videosPerListing - items.filter((i) => i.kind === "VIDEO").length;
    const issues = new Set<string>();
    const take = files.filter((f) => f.type.startsWith("video/") ? videos-- > 0 || (issues.add("One video per listing."), false) : photos-- > 0 || (issues.add("Ten photos per listing."), false));
    setPending(take.length);
    // One at a time: gentle on phones, and the order the person chose is kept.
    for (const file of take) {
      try { const done = await send(file, actorId, direct); onChange((old) => [...old, done]); } catch (e) { issues.add((e as Error).message); }
      setPending((n) => n - 1);
    }
    setProblems([...issues]);
    if (input.current) input.current.value = "";
  }
  const move = (i: number, d: number) => onChange((old) => { const next = [...old]; const [x] = next.splice(i, 1); next.splice(i + d, 0, x!); return next; });
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); };
  const tool = "grid size-9 place-items-center rounded-lg bg-surface/95 disabled:opacity-40";
  return (
    <fieldset aria-describedby={`${id}-h`}>
      <legend className="font-medium">Photos and video</legend>
      <p id={`${id}-h`} className="mb-3 text-[0.95rem] text-muted">Up to 10 photos and one video. The first photo is the cover. We remove location data from photos.</p>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((m, i) => (
          <motion.li layout key={m.id} transition={{ duration: 0.2 }} className="relative aspect-square overflow-hidden rounded-lg bg-sunken">
            {m.kind === "VIDEO" ? <video src={m.url} muted playsInline preload="metadata" className="size-full object-cover" aria-label="Your video" /> : <Image src={m.url} alt={`Photo ${i + 1}`} fill sizes="200px" className="object-cover" />}
            {i === 0 && <span className="absolute top-2 left-2 rounded bg-marigold px-2 text-sm font-semibold text-on-marigold">Cover</span>}
            <div className="absolute inset-x-2 bottom-2 flex justify-between"><span className="flex gap-1"><button type="button" disabled={i === 0} aria-label={`Move item ${i + 1} earlier`} onClick={() => move(i, -1)} className={tool}><ArrowLeft aria-hidden className="size-4" /></button><button type="button" disabled={i === items.length - 1} aria-label={`Move item ${i + 1} later`} onClick={() => move(i, 1)} className={tool}><ArrowRight aria-hidden className="size-4" /></button></span><button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => onChange((old) => old.filter((x) => x.id !== m.id))} className={cn(tool, "text-danger")}><Trash2 aria-hidden className="size-4" /></button></div>
          </motion.li>
        ))}
        {Array.from({ length: pending }, (_, i) => <li key={`p${i}`} className="skeleton aspect-square"><span className="sr-only">Uploading</span></li>)}
        <li><button type="button" disabled={pending > 0} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} className={cn("grid aspect-square w-full place-items-center rounded-lg border-2 border-dashed border-muted/50 p-2 text-center text-muted hover:border-leaf hover:text-ink", over && "border-leaf bg-good-soft")}><span className="grid justify-items-center gap-1"><ImagePlus aria-hidden className="size-7" />Add photos</span></button></li>
      </ul>
      <input ref={input} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="sr-only" tabIndex={-1} aria-label="Choose photos or a video" onChange={(e) => void add([...(e.target.files ?? [])])} />
      <div aria-live="polite">{[...problems, ...(errors.mediaIds ? [errors.mediaIds] : [])].map((p) => <p key={p} className="mt-2 text-danger">{p}</p>)}</div>
    </fieldset>
  );
}
