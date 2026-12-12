// Date simulate pentru demo (plan, Task 9): brățara BP26-DEMO + agregatele dashboard-ului.
// Seed fix → aceleași cifre la fiecare rulare. Artiștii și orele vin din data/bp2026-timetable.json.
// Rulare: node scripts/gen-sim.mjs

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { festival, slots } = JSON.parse(readFileSync(resolve(root, "data/bp2026-timetable.json"), "utf8"));
const setlists = JSON.parse(readFileSync(resolve(root, "data/setlists.json"), "utf8"));

// mulberry32
let seed = 20260712;
const rnd = () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (a, b) => a + (b - a) * rnd();
const int = (a, b) => Math.round(between(a, b));

const OFFSET_MS = 3 * 3600_000;
const localHour = (iso) => new Date(new Date(iso).getTime() + OFFSET_MS).getUTCHours();
const prio = Object.fromEntries(festival.stages.map((s) => [s.id, s.priority]));

// --- Brățara demo (fără alcool: la festival sunt și minori de 15–18 ani) ---
const wristband = {
  code: "BP26-DEMO",
  entries: [
    { day: 2, at: "2026-07-09T19:12:00+03:00" },
    { day: 3, at: "2026-07-10T20:41:00+03:00" },
    { day: 4, at: "2026-07-11T18:57:00+03:00" },
    { day: 5, at: "2026-07-12T21:20:00+03:00" },
  ],
  topUps: 4,
  spendByCategory: { food: 312, drinks_non_alcoholic: 146, merch: 180 }, // lei
  stagesScanned: festival.stages.map((s) => s.id),
};

// --- Harta mosh-ului: scenă × oră (12 → 07), intensitate 0–100 ---
// Ora festivalului: 12..23, apoi 0..7.
const HOURS = [...Array(12).keys()].map((i) => i + 12).concat([...Array(8).keys()]);
const moshHeatmap = [];
for (const st of festival.stages) {
  for (const hour of HOURS) {
    const playing = slots.filter((s) => {
      if (s.stageId !== st.id) return false;
      const sh = localHour(s.start), eh = localHour(s.end);
      const norm = (h) => (h < 12 ? h + 24 : h);
      const h = norm(hour);
      return h >= norm(sh) && h <= norm(eh);
    });
    const headliner = playing.some((s) => setlists[s.id]);
    const base = playing.length === 0 ? between(0, 6) : headliner ? between(70, 98) : between(20, 60);
    const late = hour >= 0 && hour < 6 ? 8 : 0; // nopțile sunt mai intense
    const stageW = st.id === festival.stages[0].id ? 1 : prio[st.id] === 2 ? 0.8 : 0.65;
    moshHeatmap.push({ stageId: st.id, hour, intensity: Math.min(100, Math.round((base + (playing.length ? late : 0)) * stageW)) });
  }
}

// --- Top 10 moshpit-uri: seturi cu setlist (melodii reale) ---
const topMoshes = Object.entries(setlists)
  .map(([slotId, songs]) => {
    const slot = slots.find((s) => s.id === slotId);
    const title = songs[int(0, songs.length - 1)];
    return { artist: slot.artist, title, score: int(84, 99) };
  })
  .sort((a, b) => b.score - a.score)
  .slice(0, 10);

const headliners = slots.filter((s) => setlists[s.id] && setlists[s.id].length >= 15);
const mostPhotographedSet = headliners[int(0, headliners.length - 1)].artist;

// Agregate: 155.000 de oameni în ziua de vârf (org.). Share ~18% (scenariul conservator din pitch).
const attendees = 155000;
const wrappedGenerated = int(60000, 66000);
const storiesShared = 28000;
const dashboard = {
  attendees,
  wrappedGenerated,
  storiesShared,
  avgStoryViews: 92, // Socialinsider 2025, conturi 1k–5k (proxy pentru conturi personale)
  cpmEur: 4.6, // CPM Facebook Ads România 5,38 $ (Lebesgue 2026) ≈ 4,6 €
  presaleClicks: int(8500, 9800),
  moshHeatmap,
  topMoshes,
  mostPhotographedSet,
  sources: {
    attendees: "155.000 în ziua 3 (org.): zilesinopti.ro, 12.07.2026",
    avgStoryViews: "Socialinsider, Instagram story views 2025: 92 vizualizări la conturile cu 1k–5k urmăritori",
    cpmEur: "Lebesgue, Facebook CPM by country 2026: România 5,38 $",
  },
};

writeFileSync(resolve(root, "data/wristband-demo.json"), JSON.stringify(wristband, null, 1) + "\n");
writeFileSync(resolve(root, "data/dashboard-sim.json"), JSON.stringify(dashboard, null, 1) + "\n");
console.log(`heatmap ${moshHeatmap.length} celule, top ${topMoshes.length}, cel mai fotografiat: ${mostPhotographedSet}`);
