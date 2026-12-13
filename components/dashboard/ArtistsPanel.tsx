"use client";

// „Pentru artiști" (issue #14): Wrapped-ul artistului, pentru casele de discuri. Simulat, doar text (Art. 9.1: fără poze sau logo-uri).
// Verdele e rezervat cifrelor reale (ca pe Panou): aici totul e simulat, deci cifrele sunt albe; doar linkul spre /label e verde.

import Link from "next/link";
import { useState } from "react";
import { ARTISTS, artistById, FEATURED_ARTIST_ID } from "@/lib/artists";
import { FESTIVAL } from "@/lib/festival";
import { DISPLAY, fmt, SimChip } from "@/components/dashboard/ui";

const stageName = (id: string) =>
  FESTIVAL.stages.find((s) => s.id === id)?.name ?? id;

/** O cifră pe un rând (hairline între rânduri), nu carduri identice (#26). */
function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 [&+&]:border-t [&+&]:border-white/[0.09] md:gap-6">
      <div className="min-w-0">
        <p className="text-[17px] font-semibold">{label}</p>
        {sub && <p className="text-[14px] text-white/60">{sub}</p>}
      </div>
      <p className="shrink-0 text-5xl leading-none font-black tabular-nums md:text-6xl" style={DISPLAY}>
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
    <section className="grid grid-cols-1 gap-6 md:grid-cols-[1.25fr_1fr] md:gap-10">
      <div className="min-w-0">
        <label className="flex min-w-0 items-center gap-3">
          <span className="shrink-0 text-[15px] font-semibold text-white/65">Artistul</span>
          <select
            value={a.slotId}
            onChange={(e) => setId(e.target.value)}
            className="w-full min-w-0 rounded-xl bg-white/[0.06] px-4 py-2 text-lg font-bold text-white shadow-[inset_0_0_0_1px_rgb(255_255_255/.14)] md:w-auto md:text-xl"
          >
            {ARTISTS.map((x) => (
              <option key={x.slotId} value={x.slotId}>
                {x.artist}, ziua {x.day}, {x.setStart}
              </option>
            ))}
          </select>
        </label>

        <div className="mt-5 rounded-[22px] bg-gradient-to-br from-[#3A1260] via-[#1A1150] to-[#001030] p-5 shadow-[inset_0_0_0_1px_rgb(255_255_255/.09)] md:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-semibold text-white/70">Wrapped-ul artistului</p>
            <div className="flex items-center gap-2">
              {/* F4: clasamentul real, piesă cu piesă, din pit (Song Heat, /label) */}
              <Link
                href="/label"
                className="rounded-full bg-[#73F94C]/15 px-3 py-1 text-[13px] font-semibold text-[#73F94C] hover:bg-[#73F94C]/25"
              >
                Date reale din sală →
              </Link>
              <SimChip size="lg" />
            </div>
          </div>
          <h2
            className="mt-1 text-5xl leading-none font-black break-words uppercase md:text-7xl"
            style={{ ...DISPLAY, textShadow: "3px 3px 0 #EE43DF" }}
          >
            {a.artist}
          </h2>
          <p className="mt-2 text-base text-white/65 md:text-lg">
            {stageName(a.stageId)}, ziua {a.day}, de la {a.setStart} la {a.setEnd}.
          </p>
          <div className="mt-6 flex flex-wrap items-end gap-x-8 gap-y-2">
            <p className="text-[6.5rem] leading-[0.8] font-black text-white tabular-nums md:text-[9rem]" style={DISPLAY}>
              {a.topScore}
            </p>
            <div className="min-w-0 pb-2">
              <p className="text-xl font-semibold text-white/80 md:text-2xl">Cel mai mare mosh al publicului tău</p>
              <p className="mt-1 text-3xl font-black md:text-4xl">la „{a.topSong}”</p>
            </div>
          </div>
        </div>
      </div>

      <div className="flex min-w-0 flex-col justify-center">
        <Stat label="Ora de vârf a setului" value={a.peakTime} sub="Când a sărit cel mai tare publicul." />
        <Stat label="Oameni care ți-au fotografiat setul" value={fmt(a.photographers)} sub="Din Wrapped-urile publicului." />
        <Stat label="Telefoane în pit la setul tău" value={fmt(a.fansInPit)} sub="Cu Mosh Mode pornit." />
        <p className="mt-4 flex flex-wrap items-center gap-2 text-xs text-white/55">
          <SimChip />
          Toate cifrele de aici, cu seed fix. Doar text, fără poze sau logo-uri de artiști.
        </p>
      </div>
    </section>
  );
}
