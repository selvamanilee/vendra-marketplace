/** Redraws public/samples after a change to demo-art.ts. */
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { PALETTES, SAMPLE_ART, sampleDrawing, type SampleArtName } from "./demo-art";

mkdirSync("public/samples", { recursive: true });
await Promise.all(Object.keys(SAMPLE_ART).flatMap((name) => PALETTES.map((_, i) =>
  sharp(Buffer.from(sampleDrawing(name as SampleArtName, i))).webp({ quality: 80 }).toFile(`public/samples/${name}-${i + 1}.webp`))));
