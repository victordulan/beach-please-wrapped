"use client";

import { useEffect, useMemo } from "react";
import type { SlideData } from "@/lib/types";

// Culorile pe slide; aceleași valori le folosește și exportul pe canvas (Task 8).
export const SLIDE_THEME: Record<string, { from: string; to: string; ink: string }> = {
  intro: { from: "#ff2d95", to: "#ff8a00", ink: "#ffffff" },
  sets: { from: "#5b2bff", to: "#00c2ff", ink: "#ffffff" },
  night: { from: "#0b1033", to: "#3b1d7a", ink: "#ffffff" },
  mosh: { from: "#ff3b30", to: "#7a00ff", ink: "#ffffff" },
  wristband: { from: "#00b894", to: "#0066ff", ink: "#ffffff" },
  moments: { from: "#111111", to: "#333333", ink: "#ffffff" },
  persona: { from: "#ffd400", to: "#ff2d95", ink: "#111111" },
  outro: { from: "#00c2ff", to: "#ff2d95", ink: "#ffffff" },
};
const fallback = { from: "#222", to: "#000", ink: "#fff" };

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
  const t = SLIDE_THEME[slide.key] ?? fallback;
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
    </div>
  );
}
