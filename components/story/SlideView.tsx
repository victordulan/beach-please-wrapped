"use client";

import { useEffect, useMemo } from "react";
import { slideTheme } from "@/lib/slideTheme";
import type { SlideData } from "@/lib/types";



function Photos({ photos }: { photos: Blob[] }) {
  const urls = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  return (
    <div className="grid grid-cols-2 gap-2">
      {urls.slice(0, 6).map((u, k) => (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={u} src={u} alt="" className={`aspect-square w-full rounded-xl object-cover ${k % 3 === 0 ? "rotate-1" : "-rotate-1"}`} />
      ))}
    </div>
  );
}

export default function SlideView({ slide }: { slide: SlideData }) {
  const t = slideTheme(slide.key);
  const long = slide.big.length > 14;
  return (
    <div
      className="flex h-full w-full flex-col justify-center gap-6 px-7 pt-16 pb-8"
      style={{ background: `linear-gradient(160deg, ${t.from}, ${t.to})`, color: t.ink }}
    >
      <p className="text-lg font-semibold uppercase tracking-[0.2em] opacity-80">{slide.title}</p>
      {slide.big && (
        <p className={`${long ? "text-5xl" : "text-7xl"} font-black leading-[0.95] break-words`}>{slide.big}</p>
      )}
      {slide.photos?.length ? <Photos photos={slide.photos} /> : null}
      {slide.sub && <p className="text-2xl font-semibold leading-snug">{slide.sub}</p>}
      {slide.badge && (
        <span className="self-start rounded-full bg-black/25 px-3 py-1 text-sm font-semibold">{slide.badge}</span>
      )}
      {slide.aiNote && slide.badge !== "text generat cu AI" && (
        <span className="self-start text-xs font-semibold uppercase tracking-wider opacity-70">✦ text generat cu AI</span>
      )}
    </div>
  );
}
