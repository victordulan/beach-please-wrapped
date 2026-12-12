// „Pentru artiști" (issue #14): Wrapped-ul artistului, date simulate cu seed fix (aceleași cifre la fiecare rulare).
// Intră doar seturile cu setlist real (data/setlists.json). Vârful de mosh = cel din topMoshes, dacă artistul e acolo.
// Rulare: node scripts/gen-artists.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => JSON.parse(readFileSync(resolve(root, p), "utf8"));
const { slots } = read("data/bp2026-timetable.json");
const setlists = read("data/setlists.json");
const sim = read("data/dashboard-sim.json");
const { featuredArtist } = read("data/festival.json");

let seed = 20260714; // mulberry32
const rnd = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const int = (a, b) => Math.round(a + (b - a) * rnd());

const OFFSET_MS = 3 * 3600_000;
const hhmm = (ms) => new Date(ms + OFFSET_MS).toISOString().slice(11, 16);

const artists = slots
  .filter((s) => (setlists[s.id] ?? []).length > 0)
  .map((s) => {
    const songs = setlists[s.id];
    const top = sim.topMoshes.find((m) => m.artist === s.artist);
    const start = new Date(s.start).getTime();
    const end = new Date(s.end).getTime();
    const title = top?.title ?? songs[int(0, songs.length - 1)];
    // ora de vârf: când cânta piesa (poziția ei în setlist, pe durata setului)
    const idx = Math.max(0, songs.indexOf(title));
    const peakAt = start + Math.round(((idx + 0.5) / songs.length) * (end - start));
    const hour = new Date(peakAt + OFFSET_MS).getUTCHours();
    const heat = sim.moshHeatmap.find((c) => c.stageId === s.stageId && c.hour === hour)?.intensity ?? 50;
    return {
      slotId: s.id,
      artist: s.artist,
      day: s.day,
      stageId: s.stageId,
      setStart: hhmm(start),
      setEnd: hhmm(end),
      topSong: title,
      topScore: top?.score ?? int(78, 93),
      peakTime: hhmm(peakAt),
      photographers: Math.round((int(9, 16) * 100 * (40 + heat)) / 100 / 10) * 10, // oameni care au fotografiat setul
      fansInPit: int(600, 2400),
    };
  });

const out = {
  _note: "Simulat pentru demo (scripts/gen-artists.mjs, seed fix). featured = primul artist arătat juriului (Global Records, dacă e în lineup).",
  featured: artists.find((a) => a.artist === featuredArtist)?.slotId ?? artists[0].slotId,
  artists,
};
writeFileSync(resolve(root, "data/artists-sim.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`${artists.length} artiști, featured ${out.featured}`);
