"use client";

// „Pentru artiști" (issue #14): Wrapped-ul artistului, pentru casele de discuri. Simulat, doar text (Art. 9.1: fără poze sau logo-uri).

import { useState } from "react";
import { ARTISTS, artistById, FEATURED_ARTIST_ID } from "@/lib/artists";
import { FESTIVAL } from "@/lib/festival";

const DISPLAY = {
  fontFamily: "var(--font-display)",
  fontStretch: "62%",
} as const;
const fmt = (n: number) => Math.round(n).toLocaleString("ro-RO");
const stageName = (id: string) =>
  FESTIVAL.stages.find((s) => s.id === id)?.name ?? id;

/** O cifră pe un rând (hairline între rânduri), nu carduri identice (#26). */
function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between gap-6 py-3 [&+&]:border-t [&+&]:border-white/[0.09]">
      <div className="min-w-0">
        <p className="text-[17px] font-semibold">{label}</p>
        {sub && <p className="text-[14px] text-white/55">{sub}</p>}
      </div>
      <p className="shrink-0 text-6xl leading-none font-black tabular-nums" style={DISPLAY}>
        {value}
      </p>
    </div>
  );
}

export default function ArtistsPanel() {
  const [id, setId] = useState(FEATURED_ARTIST_ID);
  const a = artistById(id) ?? ARTISTS[0];
  if (!a) return null;
  return (
    <section className="grid grid-cols-[1.25fr_1fr] gap-10">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <label className="flex items-center gap-3">
            <span className="text-[15px] font-semibold text-white/65">Artistul</span>
            <select
              value={a.slotId}
              onChange={(e) => setId(e.target.value)}
              className="rounded-xl bg-white/[0.06] px-4 py-2 text-xl font-bold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)]"
            >
              {ARTISTS.map((x) => (
                <option key={x.slotId} value={x.slotId}>
                  {x.artist}, ziua {x.day}, {x.setStart}
                </option>
              ))}
            </select>
          </label>
          <p className="rounded-full bg-[#FD7FD2]/15 px-3 py-1 text-[13px] font-semibold text-[#FD7FD2]">Simulat pentru demo</p>
        </div>

        <div className="mt-5 rounded-[22px] bg-gradient-to-br from-[#3A1260] via-[#1A1150] to-[#001030] p-7 shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)]">
          <p className="text-[15px] font-semibold text-white/65">Wrapped-ul artistului</p>
          <h2 className="mt-1 text-7xl leading-none font-black uppercase" style={{ ...DISPLAY, textShadow: "3px 3px 0 #EE43DF" }}>
            {a.artist}
          </h2>
          <p className="mt-2 text-lg text-white/60">
            {stageName(a.stageId)}, ziua {a.day}, de la {a.setStart} la {a.setEnd}.
          </p>
          <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-2">
            <p className="text-[9rem] leading-[0.8] font-black text-[#73F94C] tabular-nums" style={DISPLAY}>
              {a.topScore}
            </p>
            <div className="pb-2">
              <p className="text-2xl font-semibold text-white/80">Cel mai mare mosh al publicului tău</p>
              <p className="mt-1 text-4xl font-black">la „{a.topSong}”</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-col justify-center">
        <Stat label="Ora de vârf a setului" value={a.peakTime} sub="Când a sărit cel mai tare publicul." />
        <Stat label="Oameni care ți-au fotografiat setul" value={fmt(a.photographers)} sub="Din Wrapped-urile publicului." />
        <Stat label="Telefoane în pit la setul tău" value={fmt(a.fansInPit)} sub="Cu Mosh Mode pornit." />
        <p className="mt-4 text-xs text-white/40">Cifrele sunt simulate, cu seed fix. Doar text, fără poze sau logo-uri de artiști.</p>
      </div>
    </section>
  );
}
