"use client";
import { ArrowLeft, ArrowRight, ImagePlus, Rotate3d, Trash2 } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useId, useRef, useState, type DragEvent } from "react";
import { useFormState } from "@/components/ui/form";
import { brand } from "@/config/brand";
import { api } from "@/lib/api-client";
import { cn } from "@/lib/format";
import type { MediaView } from "@/generated/prisma/enums";
import { Button } from "@/components/ui/button";
import { MEDIA_LIMITS, SUGGESTED_VIEWS, VIDEO_TYPES, VIEW_LABELS, type Mark, type VideoType } from "@/modules/media/domain";
import { DamageEditor } from "./damage-editor";
import { SpinViewer } from "./spin-viewer";

export type Uploaded = { id: string; kind: "IMAGE" | "VIDEO"; url: string; width: number | null; height: number | null; view: MediaView | null; marks: Mark[] };
type Sent = Omit<Uploaded, "view" | "marks">;

async function toFile(canvas: HTMLCanvasElement, name: string): Promise<File> {
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.86));
  if (!blob) throw new Error(`“${name}” could not be prepared. Try another one.`);
  return new File([blob], "photo.jpg", { type: "image/jpeg" });
}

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
  return toFile(canvas, file.name);
}

/** Takes evenly spaced pictures from a video filmed while walking around the item, or turning it. */
async function framesOf(file: File, count: number, onFrame: (frame: File) => Promise<void>) {
  const video = Object.assign(document.createElement("video"), { muted: true, playsInline: true, preload: "auto", src: URL.createObjectURL(file) });
  const when = (event: string) => new Promise<void>((ok, no) => {
    const timer = setTimeout(() => no(new Error("This video could not be read. Try an MP4.")), 20_000);
    video.addEventListener(event, () => { clearTimeout(timer); ok(); }, { once: true });
    video.addEventListener("error", () => { clearTimeout(timer); no(new Error("This video could not be read. Try an MP4.")); }, { once: true });
  });
  try {
    await when("loadeddata");
    if (!Number.isFinite(video.duration) || video.duration < 2) throw new Error("Use a video at least 2 seconds long that goes all the way around.");
    const scale = Math.min(1, 900 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(video.videoWidth * scale), height: Math.round(video.videoHeight * scale) });
    for (let i = 0; i < count; i++) {
      const seeked = when("seeked");
      video.currentTime = (i / count) * video.duration + 0.01;
      await seeked;
      canvas.getContext("2d")!.drawImage(video, 0, 0, canvas.width, canvas.height);
      await onFrame(await toFile(canvas, file.name));
    }
  } finally { URL.revokeObjectURL(video.src); }
}

async function send(file: File, actorId: string, direct: boolean): Promise<Sent> {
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

async function sendFrame(file: File): Promise<Uploaded> {
  const form = new FormData();
  form.set("file", file);
  form.set("spin", "1");
  return { ...(await api<Sent>("POST", "/media", { body: form })), view: "SPIN", marks: [] };
}

export function MediaUploader({ items, onChange, actorId, direct }: { items: Uploaded[]; onChange: (next: (old: Uploaded[]) => Uploaded[]) => void; actorId: string; direct: boolean }) {
  const { errors, clear } = useFormState();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const shown = items.filter((i) => i.view !== "SPIN");
  const photos = shown.filter((i) => i.kind === "IMAGE").length;
  async function add(files: File[]) {
    setProblems([]); clear("mediaIds");
    let room = MEDIA_LIMITS.imagesPerListing - photos;
    let videos = MEDIA_LIMITS.videosPerListing - (shown.length - photos);
    const issues = new Set<string>();
    const take = files.filter((f) => f.type.startsWith("video/") ? videos-- > 0 || (issues.add("One video per listing."), false) : room-- > 0 || (issues.add(`${MEDIA_LIMITS.imagesPerListing} photos per listing.`), false));
    setPending(take.length);
    // One at a time: gentle on phones, and the order the person chose is kept.
    for (const file of take) {
      try {
        const done = await send(file, actorId, direct);
        onChange((old) => [...old, { ...done, view: done.kind === "VIDEO" ? null : SUGGESTED_VIEWS.find((v) => !old.some((o) => o.view === v)) ?? "DETAIL", marks: [] }]);
      } catch (e) { issues.add((e as Error).message); }
      setPending((n) => n - 1);
    }
    setProblems([...issues]);
    if (input.current) input.current.value = "";
  }
  const change = (mediaId: string, part: Partial<Uploaded>) => { clear("mediaIds"); onChange((old) => old.map((x) => (x.id === mediaId ? { ...x, ...part } : x))); };
  const move = (i: number, d: number) => onChange((old) => { const next = old.filter((x) => x.view !== "SPIN"); const [x] = next.splice(i, 1); next.splice(i + d, 0, x!); return [...next, ...old.filter((o) => o.view === "SPIN")]; });
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); void add([...e.dataTransfer.files]); };
  const tool = "grid size-9 place-items-center rounded-lg bg-surface/95 disabled:opacity-40";
  return (
    <fieldset aria-describedby={`${id}-h`} className="grid min-w-0 gap-6">
      <div>
        <legend className="mb-1 text-xl font-bold">Photos</legend>
        <div id={`${id}-h`} className="mb-3 max-w-[68ch] text-muted">
          <p>Add at least {MEDIA_LIMITS.minPhotos} of your own photos: front, back, both sides and a close-up. If something is damaged, add a photo of it, choose “Damage”, and mark the place.</p>
          <p className="mt-1">We add the {brand.name} name to each photo and remove its location data. Photos copied from other sites, or with another watermark, are not allowed.</p>
        </div>
        <p className="mb-3 font-medium" aria-live="polite">{photos < MEDIA_LIMITS.minPhotos ? `${photos} of ${MEDIA_LIMITS.minPhotos} photos added` : `${photos} photos added`}</p>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-4">
          {shown.map((m, i) => (
            <motion.li layout key={m.id} transition={{ duration: 0.2 }}>
              <div className="relative aspect-square overflow-hidden rounded-lg bg-sunken">
                {m.kind === "VIDEO" ? <video src={m.url} muted playsInline preload="metadata" className="size-full object-cover" aria-label="Your video" /> : <Image src={m.url} alt={`Photo ${i + 1}`} fill sizes="200px" className="object-cover" />}
                {i === 0 && <span className="absolute top-2 left-2 rounded bg-marigold px-2 text-sm font-semibold text-on-marigold">Cover</span>}
                <div className="absolute inset-x-2 bottom-2 flex justify-between"><span className="flex gap-1"><button type="button" disabled={i === 0} aria-label={`Move item ${i + 1} earlier`} onClick={() => move(i, -1)} className={tool}><ArrowLeft aria-hidden className="size-4" /></button><button type="button" disabled={i === shown.length - 1} aria-label={`Move item ${i + 1} later`} onClick={() => move(i, 1)} className={tool}><ArrowRight aria-hidden className="size-4" /></button></span><button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => onChange((old) => old.filter((x) => x.id !== m.id))} className={cn(tool, "text-danger")}><Trash2 aria-hidden className="size-4" /></button></div>
              </div>
              {m.kind === "IMAGE" && (
                <select aria-label={`What photo ${i + 1} shows`} value={m.view ?? ""} onChange={(e) => change(m.id, { view: (e.target.value || null) as MediaView | null })} className="control mt-2">
                  <option value="">Not labelled</option>
                  {Object.entries(VIEW_LABELS).filter(([v]) => v !== "SPIN").map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                </select>
              )}
            </motion.li>
          ))}
          {Array.from({ length: pending }, (_, i) => <li key={`p${i}`} className="skeleton aspect-square"><span className="sr-only">Uploading</span></li>)}
          <li><button type="button" disabled={pending > 0} onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} className={cn("grid aspect-square w-full place-items-center rounded-lg border-2 border-dashed border-muted/50 p-2 text-center text-muted hover:border-leaf hover:text-ink", over && "border-leaf bg-good-soft")}><span className="grid justify-items-center gap-1"><ImagePlus aria-hidden className="size-7" />Add photos</span></button></li>
        </ul>
        <input ref={input} type="file" multiple accept="image/*,video/mp4,video/webm,video/quicktime" className="sr-only" tabIndex={-1} aria-label="Choose photos or a video" onChange={(e) => void add([...(e.target.files ?? [])])} />
        <div aria-live="polite">{[...problems, ...(errors.mediaIds ? [errors.mediaIds] : [])].map((p) => <p key={p} className="mt-3 text-danger">{p}</p>)}</div>
        {shown.map((m, i) => m.view === "DAMAGE" && <DamageEditor key={m.id} photo={m} number={i + 1} marks={m.marks} onChange={(marks) => change(m.id, { marks })} />)}
      </div>
      <SpinUploader frames={items.filter((i) => i.view === "SPIN")} onChange={onChange} />
    </fieldset>
  );
}

function SpinUploader({ frames, onChange }: { frames: Uploaded[]; onChange: (next: (old: Uploaded[]) => Uploaded[]) => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [video, pictures] = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];
  const clearFrames = () => onChange((old) => old.filter((x) => x.view !== "SPIN"));
  async function run(files: File[], fromVideo: boolean) {
    if (!files.length) return;
    setProblem("");
    const total = fromVideo ? MEDIA_LIMITS.spinFrames : Math.min(files.length, MEDIA_LIMITS.spinFrames);
    if (total < MEDIA_LIMITS.minSpinFrames) { setProblem(`Choose at least ${MEDIA_LIMITS.minSpinFrames} pictures, taken in order around the item.`); return; }
    const done: Uploaded[] = [];
    const keep = async (frame: File) => { done.push(await sendFrame(frame)); setBusy(`${done.length} of ${total} pictures ready`); };
    setBusy("Preparing the 360° view");
    try {
      if (fromVideo) await framesOf(files[0]!, total, keep);
      else for (const f of files.slice(0, total)) await keep(await shrink(f));
      onChange((old) => [...old.filter((x) => x.view !== "SPIN"), ...done]);
    } catch (e) { setProblem((e as Error).message); }
    setBusy(null);
    for (const r of [video, pictures]) if (r.current) r.current.value = "";
  }
  return (
    <section aria-label="360° view" className="rounded-xl border border-line p-4">
      <h3 className="flex items-center gap-2 text-lg"><Rotate3d aria-hidden className="size-5" />360° view <span className="font-normal text-muted">(optional)</span></h3>
      <p className="mt-1 max-w-[68ch] text-muted">Film the item once while you walk all the way around it, or turn it slowly on a table. We make the view from your video. You can also choose {MEDIA_LIMITS.minSpinFrames} to {MEDIA_LIMITS.spinFrames} pictures taken in order.</p>
      {frames.length > 0 && <div className="relative mt-4 aspect-[4/3] max-w-md overflow-hidden rounded-lg bg-sunken"><SpinViewer key={frames[0]!.id} frames={frames.map((f) => f.url)} title="your item" /></div>}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => video.current?.click()}>{frames.length ? "Use another video" : "Choose a video"}</Button>
        <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => pictures.current?.click()}>Choose pictures</Button>
        {frames.length > 0 && <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={clearFrames}>Remove 360° view</Button>}
        <span aria-live="polite" className="text-muted">{busy}</span>
      </div>
      {problem && <p role="alert" className="mt-3 text-danger">{problem}</p>}
      <input ref={video} type="file" accept="video/*" className="sr-only" tabIndex={-1} aria-label="Video for the 360° view" onChange={(e) => void run([...(e.target.files ?? [])], true)} />
      <input ref={pictures} type="file" multiple accept="image/*" className="sr-only" tabIndex={-1} aria-label="Pictures for the 360° view" onChange={(e) => void run([...(e.target.files ?? [])], false)} />
    </section>
  );
}
