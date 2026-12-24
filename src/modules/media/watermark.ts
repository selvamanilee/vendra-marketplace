import { readFile } from "node:fs/promises";
import path from "node:path";
import * as opentype from "opentype.js";
import { brand } from "@/config/brand";

// Bundlers and plain Node disagree on how this CommonJS package exports its functions.
const { parse } = (opentype as typeof opentype & { default?: typeof opentype }).default ?? opentype;
let font: Promise<opentype.Font> | undefined;
const load = () => (font ??= readFile(path.join(process.cwd(), "node_modules/@fontsource/anek-latin/files/anek-latin-latin-700-normal.woff"))
  .then((b) => parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer)));

/** The brand name for the lower right corner, as outlines, so that it looks the same on every server. */
export async function watermark(width: number, height: number): Promise<Buffer> {
  const f = await load();
  const size = Math.max(16, Math.min(width, height) * 0.06);
  const text = f.getAdvanceWidth(brand.name, size);
  const outline = f.getPath(brand.name, width - text - size * 0.6, height - size * 0.6, size).toPathData(1);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><path d="${outline}" fill="#fff" fill-opacity=".85" stroke="#000" stroke-opacity=".4" stroke-width="${(size * 0.07).toFixed(1)}" paint-order="stroke" stroke-linejoin="round"/></svg>`);
}
