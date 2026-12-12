// Wrapped demo realist (issue #9): data/demo-wrapped.json din programul real (data/bp2026-timetable.json).
// 14 seturi diferite, pe 5 zile: headlineri + 3 seturi românești. Seed fix → mereu același rezultat.
// Rulare: node scripts/gen-demo.mjs
//
// Coerență cu restul story-ului:
// - ultima poză 04:12 pe 11 iulie (noaptea Zilei 3), ca în scriptul de pitch; niciun set nu are poze după 04:12;
// - cea mai lungă zi = Ziua 3, 16:42 → 04:12 = 11,5 ore (story-ul estimează bara din ultima poză);
// - ~7 poze la golden hour (20:00–21:00), din seturile de la 19:30 și 20:15;
// - topArtist = setul cu cele mai multe poze; mainStageMinutes = suma reală a minutelor de la Main Stage;
// - badge „5 din 5 zile” (cel cu Carti nu se potrivește: Carti începe la 04:45, după ultima poză).

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const tt = JSON.parse(readFileSync(resolve(root, "data/bp2026-timetable.json"), "utf8"));
const outPath = resolve(root, "data/demo-wrapped.json");
const prev = JSON.parse(readFileSync(outPath, "utf8"));
const brand = JSON.parse(readFileSync(resolve(root, "data/festival.json"), "utf8")); // numele: un singur loc

// mulberry32: PRNG mic, determinist
function rng(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(2026);

// [ziua, artistul, câte poze, câte minute a stat (max), limita de sus a ultimei poze (opțional)]
const PICKS = [
  [1, "Killa Fonic", 9, 40],
  [2, "prettifun", 8, 45],
  [2, "Nemzzz", 11, 50],
  [3, "Rich Amiri", 7, 45],
  [3, "Puya", 12, 55],
  [3, "Ski Mask the Slump God", 14, 60],
  [3, "Yeat", 24, 70],
  [4, "B.U.G. Mafia", 13, 60],
  [4, "Quavo", 15, 65],
  [4, "Future", 18, 70],
  [4, "Sheck Wes", 6, 15, "2026-07-12T04:05:00+03:00"],
  [5, "SoFaygo", 8, 45],
  [5, "Tyla", 16, 60],
  [5, "Don Toliver", 17, 70],
];

const pad = (n) => String(n).padStart(2, "0");
/** ISO cu +03:00 (ora României vara), ca restul datelor. */
function iso(ms) {
  const d = new Date(ms + 3 * 3600_000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:00+03:00`;
}

const sets = PICKS.map(([day, artist, photos, stay, cap]) => {
  const slot = tt.slots.find((s) => s.day === day && s.artist === artist);
  if (!slot) throw new Error(`Nu găsesc setul: Ziua ${day} · ${artist}`);
  const s0 = Date.parse(slot.start);
  const s1 = Math.min(Date.parse(slot.end), cap ? Date.parse(cap) : Infinity);
  const len = (s1 - s0) / 60_000;
  const minutes = Math.max(10, Math.min(stay, Math.round(len * (0.75 + rand() * 0.25))));
  const first = s0 + Math.round(rand() * Math.max(0, len - minutes)) * 60_000;
  return {
    slotId: slot.id,
    artist: slot.artist,
    stageId: slot.stageId,
    day: slot.day,
    mediaIds: Array.from({ length: photos }, (_, k) => `demo-${slot.id}-${k + 1}`),
    firstAt: iso(first),
    lastAt: iso(first + minutes * 60_000),
    minutes,
  };
}).sort((a, b) => Date.parse(a.firstAt) - Date.parse(b.firstAt));

const top = [...sets].sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.minutes - a.minutes)[0];
const mainStageMinutes = sets.filter((s) => s.stageId === "main").reduce((a, s) => a + s.minutes, 0);

const demo = {
  _note:
    "Wrapped demo (date fictive) generat de scripts/gen-demo.mjs din programul real: 14 seturi diferite pe 5 zile. Numele stau doar în data/ (Art. 9.1).",
  festivalName: brand.name,
  nextEdition: brand.nextEdition,
  presaleUrl: brand.presaleUrl,
  badges: ["5 din 5 zile"],
  stats: {
    photoCount: 312,
    videoCount: 41,
    undatedCount: 9,
    inWindowCount: 287,
    daysPresent: [1, 2, 3, 4, 5],
    sets,
    topArtist: top.artist,
    mainStageMinutes,
    latestShot: { at: "2026-07-11T04:12:00+03:00", label: "04:12" },
    earliestShot: { at: "2026-07-10T16:42:00+03:00", label: "16:42" },
    goldenHourCount: 7,
    longestDay: { day: 3, hours: 11.5 },
    topMosh: prev.stats.topMosh,
  },
};

writeFileSync(outPath, JSON.stringify(demo, null, 2) + "\n");
console.log(`${sets.length} seturi, ${new Set(sets.map((s) => s.artist)).size} artiști, topArtist=${top.artist}, mainStageMinutes=${mainStageMinutes}`);
for (const s of sets) console.log(`  Ziua ${s.day} · ${s.firstAt.slice(11, 16)}–${s.lastAt.slice(11, 16)} · ${s.stageId} · ${s.artist} · ${s.mediaIds.length} poze`);
