import Image from "next/image";
import type { ReactNode } from "react";
import type { Mark } from "@/modules/media/domain";

export type Picture = { url: string; width: number | null; height: number | null };

/** Fits a photo into a 4:3 frame. Children are placed relative to the photo itself, not the frame around it. */
export function MarkedPhoto({ photo, alt, children, preload }: { photo: Picture; alt: string; children?: ReactNode; preload?: boolean }) {
  const ratio = (photo.width || 4) / (photo.height || 3) / (4 / 3);
  return (
    <div className="absolute inset-0 grid place-items-center">
      <div className="relative" style={ratio > 1 ? { width: "100%", height: `${100 / ratio}%` } : { height: "100%", width: `${ratio * 100}%` }}>
        <Image src={photo.url} alt={alt} fill preload={preload} draggable={false} sizes="(max-width: 1024px) 100vw, 720px" className="object-contain" />
        {children}
      </div>
    </div>
  );
}

export const markStyle = (m: Mark) => ({ left: `${m.x * 100}%`, top: `${m.y * 100}%` });
export const markClass = "absolute grid size-8 -translate-1/2 place-items-center rounded-full border-2 border-white bg-[#b3261e] text-base font-bold text-white shadow";
