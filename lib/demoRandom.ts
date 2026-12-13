// „Vezi un Wrapped demo” (Victor, 13 dec): TOTUL e aleatoriu la fiecare rulare: zilele, seturile din programul real,
// minutele pe set, pozele și clipurile, ora ultimei poze, golden hour, badge-ul de festivalier, mosh-ul și melodia,
// badge-urile de noapte și brățara. O galerie FICTIVĂ (ore inventate, fără fișiere) trece prin pipeline-ul real
// (buildWrappedStats, withDayRange, splitBadges), deci toate cifrele din story se leagă între ele.
// Doar demo-ul trece pe aici; Wrapped-ul din poze, cel fără poze și cel din bilet rămân neatinse.
// Jury (13 dec), „Vezi recordul în Wrapped” din Mosh Mode: același demo aleatoriu, dar cu vârful REAL de pe telefon
// (opts.peak) ca topMosh, iar badge-ul de festivalier ales consecvent cu scorul lui (≥ 85 = Mosh Pit Menace).
import demoCrewNames from "@/data/demo-crew-names.json";
import { personaFromStats } from "@/lib/ai/personas";
import { demoSetBounds } from "@/lib/demo";
import { MAIN_STAGE_ID, OFFSET_MS } from "@/lib/festival";
import { songAt } from "@/lib/mosh/song";
import { buildWrappedStats, inGoldenHour } from "@/lib/stats";
import { SETLISTS, SLOTS } from "@/lib/timetable";
import type { CapturedMedia, MoshPeak, PersonaId, SetMatch, SetSlot, WrappedStats } from "@/lib/types";
import { withDayRange } from "@/lib/wrapped/flow";
import { splitBadges } from "@/lib/wrapped/story";

type Rng = () => number;
const MIN = 60_000;
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

/** Badge-urile de festivalier la care ajunge o galerie fără fețe (personaFromStats); demo-ul alege unul la întâmplare. */
export const DEMO_PERSONAS = ["mosh_pit_menace", "night_shift", "sunset_chaser", "headliner_hunter", "front_row_warrior"] as const satisfies readonly PersonaId[];

const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.min(hi - lo, Math.floor(Math.max(0, rng()) * (hi - lo + 1)));
const pick = <T,>(rng: Rng, xs: readonly T[]): T => xs[randInt(rng, 0, xs.length - 1)];
const t = (iso: string) => new Date(iso).getTime();

/** Ora locală (UTC+3) a zilei de festival `day` (1 = 8 iulie); `hh` ≥ 24 = după miezul nopții. */
function localAt(day: number, hh: number, mm: number): Date {
  const base = Date.UTC(2026, 6, 7 + day, 0, 0) - OFFSET_MS; // miezul nopții local, ziua de festival
  return new Date(base + (hh * 60 + mm) * MIN);
}

type DemoPersona = (typeof DEMO_PERSONAS)[number];
type Plan = { persona: DemoPersona; peak: MoshPeak | null };

/** Badge-urile la care poate ajunge o galerie cu vârful dat: personaFromStats pune ≥ 85 înaintea oricărei alte reguli. */
function personasFor(peak: MoshPeak | null): readonly DemoPersona[] {
  if (!peak) return DEMO_PERSONAS;
  return peak.score >= 85 ? ["mosh_pit_menace"] : DEMO_PERSONAS.filter((p) => p !== "mosh_pit_menace");
}
type Gallery = { media: CapturedMedia[]; sets: SetMatch[]; mosh: MoshPeak };

const SPEND = ["mâncare", "băuturi răcoritoare", "merch"] as const;

function media(id: string, at: Date | null, rng: Rng, videoShare = 0.15): CapturedMedia {
  const kind = rng() < videoShare ? "video" : "photo";
  return { id, file: null as unknown as File, kind, capturedAt: at, timeSource: at ? (kind === "photo" ? "exif" : "video-meta") : "none" };
}

/** Seturile unei zile: un drum aleator prin program, fără suprapuneri (sosești după ce ai plecat de la setul dinainte). */
function walkDay(day: number, rng: Rng, p: number, lateOk: boolean): SetSlot[] {
  const slots = SLOTS.filter((s) => s.day === day).sort((a, b) => t(a.start) - t(b.start));
  const out: SetSlot[] = [];
  let free = -Infinity;
  for (const s of slots) {
    if (t(s.start) < free) continue;
    // fără Night Shift: nimic după 02:30 (ultima poză ar ieși după 03:00)
    if (!lateOk && t(s.end) > localAt(day, 26, 30).getTime()) continue;
    if (rng() >= p) continue;
    out.push(s);
    free = t(s.end);
  }
  return out;
}

function gallery(plan: Plan, rng: Rng): Gallery {
  const night = plan.persona === "night_shift";
  const nDays = randInt(rng, 2, 5);
  const days = [1, 2, 3, 4, 5].sort(() => rng() - 0.5).slice(0, nDays).sort((a, b) => a - b);
  const p = plan.persona === "headliner_hunter" ? 0.75 : plan.persona === "front_row_warrior" ? 0.35 : 0.45 + rng() * 0.25;

  const items: CapturedMedia[] = [];
  const sets: SetMatch[] = [];
  for (const day of days) {
    for (const slot of walkDay(day, rng, p, night)) {
      const start = t(slot.start);
      const len = (t(slot.end) - start) / MIN;
      const [lo, hi] = demoSetBounds(len);
      const minutes = randInt(rng, lo, hi);
      const first = start + randInt(rng, 0, Math.max(0, Math.floor(len) - minutes)) * MIN;
      const last = first + minutes * MIN;
      const n = randInt(rng, 2, 16);
      const ids: string[] = [];
      for (let k = 0; k < n; k++) {
        const at = k === 0 ? first : k === n - 1 ? last : first + Math.floor(rng() * (last - first));
        const id = `demo-r-${slot.id}-${k}`;
        ids.push(id);
        items.push(media(id, new Date(at), rng));
      }
      sets.push({ slotId: slot.id, artist: slot.artist, stageId: slot.stageId, day: slot.day, mediaIds: ids, firstAt: new Date(first), lastAt: new Date(last), minutes });
    }
  }

  // pozele dintre seturi (plajă, prieteni, mâncare): 16:00 → 01:30
  const wander = randInt(rng, 8, 70);
  for (let k = 0; k < wander; k++) {
    const day = pick(rng, days);
    items.push(media(`demo-w-${k}`, localAt(day, 16, randInt(rng, 0, 9 * 60 + 30)), rng, 0.1));
  }
  // golden hour (20:00–21:15): ≥ 5 pentru Sunset Chaser, câteva altfel
  const golden = plan.persona === "sunset_chaser" ? randInt(rng, 5, 14) : randInt(rng, 0, 3);
  for (let k = 0; k < golden; k++) items.push({ ...media(`demo-g-${k}`, localAt(pick(rng, days), 20, randInt(rng, 0, 75)), rng, 0), kind: "photo" });
  // Night Shift: ultima poză între 03:00 și 05:40
  if (night) {
    const n = randInt(rng, 1, 4);
    for (let k = 0; k < n; k++) items.push(media(`demo-n-${k}`, localAt(pick(rng, days), 27, randInt(rng, 0, 160)), rng, 0.2));
  }
  // fără dată (capturi de ecran, poze primite)
  for (let k = 0, u = randInt(rng, 0, 12); k < u; k++) items.push(media(`demo-u-${k}`, null, rng, 0.1));
  // Sunset Chaser are prioritate peste Headliner Hunter (personaFromStats): o galerie cu ≥ 10 seturi are aproape mereu
  // ≥ 5 poze din seturile de 20:00–21:15. În afara planului Sunset Chaser, pozele de golden hour peste 4 devin clipuri
  // (clipurile nu intră în goldenHourCount), ca toate cele cinci badge-uri să rămână accesibile.
  if (plan.persona !== "sunset_chaser") {
    let seen = 0;
    for (const m of items) {
      if (m.kind === "photo" && m.capturedAt && inGoldenHour(m.capturedAt) && ++seen > 4) {
        m.kind = "video";
        m.timeSource = "video-meta";
      }
    }
  }

  // vârful real (Mosh Mode, azi): intră neschimbat, cu ora, melodia și sesiunea lui (cardul mosh îl arată ca „azi”)
  if (plan.peak) return { media: items, sets: sets.sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime()), mosh: plan.peak };

  // mosh: într-unul dintre seturi (mai des pe scena mare), cu piesa estimată din setlist
  const set = pick(rng, [...sets, ...sets.filter((x) => x.stageId === MAIN_STAGE_ID)]);
  const score = plan.persona === "mosh_pit_menace" ? randInt(rng, 85, 95) : randInt(rng, 35, 84);
  const at = new Date(set ? set.firstAt.getTime() + Math.floor(rng() * (set.lastAt.getTime() - set.firstAt.getTime())) : Date.now());
  const slot = set ? SLOTS.find((s) => s.id === set.slotId) : undefined;
  const song = slot ? songAt(slot, SETLISTS[slot.id], at) : null;
  const session = {
    measuredMs: randInt(rng, 5, 28) * MIN,
    longestMoshMs: randInt(rng, 12, 64) * 1000,
    waves: randInt(rng, 2, 11),
    peak: score,
    gaps: [],
    gapCount: 0,
  };
  const mosh = { score, peakG: Math.round(score * (4.8 / 94) * 10) / 10, at, song, source: "live", session } as unknown as MoshPeak;
  return { media: items, sets: sets.sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime()), mosh };
}

function ok(stats: WrappedStats, plan: Plan): boolean {
  if (stats.sets.length < 4 || stats.daysPresent.length < 2) return false;
  const by = new Map<string, number>();
  for (const x of stats.sets) by.set(x.artist, (by.get(x.artist) ?? 0) + x.minutes);
  if (by.size < 3) return false;
  const [a, b] = [...by.values()].sort((p, q) => q - p);
  if (a === b) return false; // egalitate pe locul 1 = fără quiz pe seturi
  return personaFromStats(stats, NO_FACES) === plan.persona;
}

/** Câți prieteni are crew-ul demo: 1–5, mai ales 3–5 (5% / 10% / 25% / 30% / 30%). */
const CREW_SIZE_W = [0.05, 0.1, 0.25, 0.3, 0.3] as const;

/**
 * Crew-ul FICTIV al cardului crewtop (doar „Vezi un Wrapped demo”): 1–5 porecle distincte din data/demo-crew-names.json
 * și minute împreună plauzibile: multiplu de 5 (ferestrele din lib/crewTime), distincte, descrescătoare, primul între
 * 25% și 55% din `totalMin` (timpul rulării la festival), niciunul peste el. Fluxurile reale nu trec pe aici.
 */
export function demoCrewTop(rng: Rng, totalMin: number): { name: string; minutes: number }[] {
  const total = Math.max(30, Math.floor(Number.isFinite(totalMin) ? totalMin : 0));
  let u = rng();
  let n = 1;
  for (let k = 0; k < CREW_SIZE_W.length; k++) {
    if (u < CREW_SIZE_W[k]) {
      n = k + 1;
      break;
    }
    u -= CREW_SIZE_W[k];
    n = k + 1;
  }
  const pool = [...demoCrewNames.names];
  const names: string[] = [];
  while (names.length < n && pool.length) names.push(pool.splice(randInt(rng, 0, pool.length - 1), 1)[0]);
  const out: { name: string; minutes: number }[] = [];
  let prev = Math.floor((total * (0.25 + 0.3 * rng())) / 5) * 5 + 5;
  for (const name of names) {
    // fiecare următor: 55–92% din cel dinainte, rotunjit la 5 și strict mai mic
    const cap = prev - 5;
    if (cap < 5) break;
    const want = out.length === 0 ? cap : Math.floor((prev * (0.55 + 0.37 * rng())) / 5) * 5;
    out.push({ name, minutes: Math.max(5, Math.min(cap, want)) });
    prev = out[out.length - 1].minutes;
  }
  return out;
}

/** Timpul rulării la festival (minute): pe fiecare zi, de la prima la ultima poză datată. */
function festivalMinutes(items: CapturedMedia[]): number {
  const byDay = new Map<number, [number, number]>();
  for (const m of items) {
    if (!m.capturedAt) continue;
    const t = m.capturedAt.getTime();
    const day = Math.floor((t + OFFSET_MS - 6 * 3600_000) / 86_400_000); // ziua de festival trece de miezul nopții
    const r = byDay.get(day);
    byDay.set(day, r ? [Math.min(r[0], t), Math.max(r[1], t)] : [t, t]);
  }
  let sum = 0;
  for (const [a, b] of byDay.values()) sum += (b - a) / MIN;
  return Math.round(sum);
}

export type DemoGalleryRun = {
  /** Crew-ul fictiv al cardului crewtop (porecle din data/, minute aleatorii). */
  crewTop: { name: string; minutes: number }[];
  stats: WrappedStats;
  badges: { night: string[]; other: string[] };
  wristband: { entries: number; topUps: number; topSpend: string };
};

export type DemoGalleryOptions = {
  /** Vârful real din Mosh Mode (bestMoshPeak()); scor sub 1 sau null = mosh aleatoriu, ca în demo-ul obișnuit. */
  peak?: MoshPeak | null;
};

/** O rulare de demo: badge-ul de festivalier ales la întâmplare, apoi o galerie fictivă care chiar duce la el. */
export function demoGalleryRun(rng: Rng = Math.random, opts: DemoGalleryOptions = {}): DemoGalleryRun {
  const peak = opts.peak && Number.isFinite(opts.peak.score) && opts.peak.score >= 1 ? opts.peak : null;
  const allowed = personasFor(peak);
  const plan: Plan = { persona: pick(rng, allowed), peak };
  let g = gallery(plan, rng);
  let stats = withDayRange(buildWrappedStats(g.media, g.sets, [g.mosh]), g.media);
  // până la 400 de încercări (o rulare durează ~0,1 ms); la fiecare 50, alt badge, ca să nu rămânem blocați pe unul
  for (let k = 1; k < 400 && !ok(stats, plan); k++) {
    if (k % 50 === 0) plan.persona = pick(rng, allowed);
    g = gallery(plan, rng);
    stats = withDayRange(buildWrappedStats(g.media, g.sets, [g.mosh]), g.media);
  }
  const dated = g.media.filter((m) => m.capturedAt);
  const days = stats.daysPresent.length;
  return {
    stats,
    crewTop: demoCrewTop(rng, festivalMinutes(g.media)),
    badges: splitBadges(stats, dated),
    wristband: { entries: randInt(rng, days, days * 2 + 2), topUps: randInt(rng, 1, 6), topSpend: pick(rng, SPEND) },
  };
}
