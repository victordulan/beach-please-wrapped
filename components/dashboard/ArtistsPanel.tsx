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

function Stat({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-2xl bg-[#0B1B45] px-5 py-4">
      <p className="text-sm font-bold tracking-widest text-[#A9A6C0] uppercase">
        {label}
      </p>
      <p
        className="mt-1 text-6xl leading-none font-black tabular-nums"
        style={DISPLAY}
      >
        {value}
      </p>
      {sub && <p className="mt-2 text-base text-white/60">{sub}</p>}
    </div>
  );
}

export default function ArtistsPanel() {
  const [id, setId] = useState(FEATURED_ARTIST_ID);
  const a = artistById(id) ?? ARTISTS[0];
  if (!a) return null;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <label className="flex items-center gap-3 text-lg font-bold">
          <span className="text-[#A9A6C0] uppercase tracking-widest text-sm">
            Artistul
          </span>
          <select
            value={a.slotId}
            onChange={(e) => setId(e.target.value)}
            className="rounded-xl border-2 border-white/20 bg-[#0B1B45] px-4 py-2 text-xl font-bold text-white"
          >
            {ARTISTS.map((x) => (
              <option key={x.slotId} value={x.slotId}>
                {x.artist} · Ziua {x.day} · {x.setStart}
              </option>
            ))}
          </select>
        </label>
        <p className="rounded-full border border-[#FD7FD2]/60 px-4 py-1.5 text-sm font-bold tracking-widest text-[#FD7FD2] uppercase">
          Simulat pentru demo
        </p>
      </div>

      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#3A1260] via-[#1A1150] to-[#001030] p-7">
        <p className="text-sm font-bold tracking-[0.3em] text-[#FD7FD2] uppercase">
          Wrapped-ul artistului
        </p>
        <h2
          className="mt-1 text-7xl leading-none font-black uppercase"
          style={DISPLAY}
        >
          {a.artist}
        </h2>
        <p className="mt-2 text-lg text-white/60">
          {stageName(a.stageId)} · Ziua {a.day} · {a.setStart}–{a.setEnd}
        </p>

        <div className="mt-5 flex flex-wrap items-end gap-x-8 gap-y-2">
          <p
            className="text-[9rem] leading-[0.8] font-black text-[#73F94C] tabular-nums"
            style={DISPLAY}
          >
            {a.topScore}
          </p>
          <div className="pb-2">
            <p className="text-2xl font-bold text-white/80">
              Cel mai mare mosh al publicului tău
            </p>
            <p className="mt-1 text-4xl font-black">la „{a.topSong}”</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Stat
          label="Ora de vârf a setului"
          value={a.peakTime}
          sub="când a sărit cel mai tare publicul"
        />
        <Stat
          label="Ți-au fotografiat setul"
          value={fmt(a.photographers)}
          sub="de oameni, din Wrapped-urile publicului"
        />
        <Stat
          label="În pit cu Mosh Mode"
          value={fmt(a.fansInPit)}
          sub="de telefoane care au sărit la setul tău"
        />
      </div>
      <p className="text-xs text-white/40">
        Cifre simulate (scripts/gen-artists.mjs, seed fix). Doar text, fără poze
        sau logo-uri de artiști.
      </p>
    </section>
  );
}
