/**
 * Downloads the photographs named in photo-products.json, adds the brand name, and writes them to public/samples/photos.
 * Files that exist are kept, so it can be stopped and repeated. Also writes docs/photo-credits.md.
 * Usage: npm run samples:photos
 */
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { watermark } from "@/modules/media/watermark";
import { creditLine, frameUrl, PHOTO_PRODUCTS, photoUrl, type PhotoProduct } from "./photo-products";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function download(url: string): Promise<Buffer> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": "sample-photo-fetcher/1.0" }, signal: AbortSignal.timeout(60_000) });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (res.status !== 429 && res.status < 500) throw new Error(`${res.status} for ${url}`);
    await wait((Number(res.headers.get("retry-after")) || 5) * 1000);
  }
  throw new Error(`Gave up on ${url}`);
}

type Box = { left: number; top: number; width: number; height: number };
async function save(input: Buffer, url: string, size: number, quality: number, box?: Box) {
  const image = sharp(input).rotate().flatten({ background: "#fff" });
  const { data, info } = await (box ? sharp(await image.toBuffer()).extract(box) : image).resize({ width: size, height: size, fit: "inside", withoutEnlargement: true }).toBuffer({ resolveWithObject: true });
  const file = path.join("public", url);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, await sharp(data).composite([{ input: await watermark(info.width, info.height) }]).webp({ quality, effort: 6 }).toBuffer());
}

/** The part of the picture the item needs in every frame, so that it fills the viewer and does not jump. */
async function sharedBox(frames: Buffer[]): Promise<Box> {
  const { width, height } = await sharp(frames[0]).metadata();
  let [x1, y1, x2, y2] = [width, height, 0, 0];
  for (const f of frames) {
    const { info } = await sharp(f).trim({ background: "#fff", threshold: 12 }).toBuffer({ resolveWithObject: true });
    const [left, top] = [-(info.trimOffsetLeft ?? 0), -(info.trimOffsetTop ?? 0)];
    [x1, y1, x2, y2] = [Math.min(x1, left), Math.min(y1, top), Math.max(x2, left + info.width), Math.max(y2, top + info.height)];
  }
  const pad = Math.round(Math.max(x2 - x1, y2 - y1) * 0.04);
  [x1, y1, x2, y2] = [Math.max(0, x1 - pad), Math.max(0, y1 - pad), Math.min(width, x2 + pad), Math.min(height, y2 + pad)];
  return { left: x1, top: y1, width: x2 - x1, height: y2 - y1 };
}

async function prepare(p: PhotoProduct) {
  const missing = (url: string) => !existsSync(path.join("public", url));
  const isFrame = (src: string) => p.spin.includes(src);
  const needSpin = p.spin.some((_, n) => missing(frameUrl(p, n))) || p.photos.some((x, n) => isFrame(x.src) && missing(photoUrl(p, n)));
  const frames = needSpin ? await Promise.all(p.spin.map(download)) : [];
  const box = needSpin ? await sharedBox(frames) : undefined;
  for (const [n, frame] of frames.entries()) if (missing(frameUrl(p, n))) await save(frame, frameUrl(p, n), 640, 66, box);
  for (const [n, photo] of p.photos.entries()) {
    if (!missing(photoUrl(p, n))) continue;
    const at = p.spin.indexOf(photo.src);
    await save(at >= 0 ? frames[at]! : await download(photo.src), photoUrl(p, n), 1100, 76, at >= 0 ? box : undefined);
  }
}

// A few at a time from the bulk store; Wikimedia asks for one at a time.
const queue = PHOTO_PRODUCTS.filter((p) => !p.credit.sourceUrl.includes("wikimedia"));
await Promise.all([
  ...Array.from({ length: 4 }, async () => { for (let p = queue.shift(); p; p = queue.shift()) await prepare(p); }),
  (async () => { for (const p of PHOTO_PRODUCTS.filter((x) => x.credit.sourceUrl.includes("wikimedia"))) await prepare(p); })(),
]);

const json = JSON.parse(await readFile("prisma/photo-products.json", "utf8")) as { photos: { width?: number; height?: number }[] }[];
for (const [i, p] of PHOTO_PRODUCTS.entries()) for (const n of p.photos.keys()) {
  const { width, height } = await sharp(path.join("public", photoUrl(p, n))).metadata();
  Object.assign(json[i]!.photos[n]!, { width, height });
}
await writeFile("prisma/photo-products.json", `${JSON.stringify(json, null, 1)}\n`);

const link = (text: string, url: string) => `[${text}](${url.replace(/\(/g, "%28").replace(/\)/g, "%29")})`;
const rows = PHOTO_PRODUCTS.flatMap((p) => {
  const own = p.photos.filter((x) => !x.credit);
  const row = (name: string, c: PhotoProduct["credit"], originals: string) => `| ${name} | ${creditLine(c)} | ${link("Licence", c.licenceUrl)} | ${originals} |`;
  return [
    row(p.title, p.credit, own.some((x) => x.page) ? own.map((x, n) => link(String(n + 1), x.page!)).join(" ") : link("Source", p.credit.sourceUrl)),
    ...p.photos.flatMap((x) => (x.credit ? [row(`${p.title}, damage example`, x.credit, link("Original", x.page ?? x.credit.sourceUrl))] : [])),
  ];
});
await writeFile("docs/photo-credits.md", `# Photo credits\n\nWritten by \`npm run samples:photos\`. These photographs are used on sample listings only. Each may be reused and changed under the licence shown; photos under a ShareAlike licence keep that licence in their changed form. The people and companies named do not endorse this site.\n\n| Sample | Credit | Licence | Original |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n`);
console.log(`${PHOTO_PRODUCTS.length} products, ${PHOTO_PRODUCTS.reduce((n, p) => n + p.photos.length, 0)} photos, ${PHOTO_PRODUCTS.filter((p) => p.spin.length).length} with a 360° view.`);
