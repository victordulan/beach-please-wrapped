// Orchestratorul fluxului Wrapped (Task 4 + legarea Task 5 și 7).
// Primește funcțiile ca parametri: citirea orei și statisticile vin de la laptopul 2 (Task 3),
// semnalele și mosh-ul din clipuri de la laptopul 1. Totul rulează pe telefon, fișier cu fișier.
import { festivalDay } from "@/lib/festival";
import type { CapturedMedia, MoshPeak, PhotoSignals, SetMatch, SetSlot, WrappedStats } from "@/lib/types";

export type PipelineDeps = {
  readCapturedAt: (file: File) => Promise<CapturedMedia>;
  inWindow: (at: Date) => boolean;
  matchMedia: (media: { id: string; capturedAt: Date | null }[]) => SetMatch[];
  buildWrappedStats: (media: CapturedMedia[], matches: SetMatch[], peaks: MoshPeak[]) => WrappedStats;
  computeSignals?: (media: CapturedMedia, opts?: { tiles?: boolean }) => Promise<PhotoSignals>;
  analyzeVideoMosh?: (media: CapturedMedia) => Promise<MoshPeak | null>;
};

export type Progress = { phase: "times" | "signals" | "videos" | "done"; done: number; total: number };

export type PipelineResult = {
  media: CapturedMedia[];
  inWindowMedia: CapturedMedia[];
  matches: SetMatch[];
  signals: PhotoSignals[];
  videoPeaks: MoshPeak[];
  stats: WrappedStats;
};

export const MAX_SIGNAL_PHOTOS = 150; // peste atât, semnalele se iau dintr-un eșantion uniform
export const TILE_MAX_PHOTOS = 40; // detecția pe bucăți (fețe mici) doar pentru galerii mici
export const MAX_VIDEOS = 8;

const tick = () => new Promise((r) => setTimeout(r, 0)); // lasă UI-ul să respire între fișiere

/** Ia `n` elemente distribuite uniform (păstrează și începutul, și finalul festivalului). */
export function sample<T>(xs: T[], n: number): T[] {
  if (xs.length <= n) return xs;
  return Array.from({ length: n }, (_, k) => xs[Math.floor((k * xs.length) / n)]);
}

export async function runPipeline(
  files: File[],
  deps: PipelineDeps,
  livePeaks: MoshPeak[],
  onProgress: (p: Progress) => void,
): Promise<PipelineResult> {
  // 1. Ora fiecărui fișier, pe rând (iPhone închide pagina la multe decodări deodată).
  const media: CapturedMedia[] = [];
  for (const [i, f] of files.entries()) {
    onProgress({ phase: "times", done: i, total: files.length });
    try {
      media.push(await deps.readCapturedAt(f));
    } catch {
      // fișier stricat sau format necunoscut: îl sărim
    }
    if (i % 10 === 9) await tick();
  }
  onProgress({ phase: "times", done: files.length, total: files.length });

  // 2. Potrivirea pe seturi, doar pentru ce e în fereastra festivalului.
  const inWindowMedia = media.filter((m) => m.capturedAt && deps.inWindow(m.capturedAt));
  const matches = deps.matchMedia(inWindowMedia.map((m) => ({ id: m.id, capturedAt: m.capturedAt })));

  // 3. Semnalele pozelor (fețe, lumină, claritate).
  const photos = sample(
    inWindowMedia.filter((m) => m.kind === "photo"),
    MAX_SIGNAL_PHOTOS,
  );
  const signals: PhotoSignals[] = [];
  if (deps.computeSignals) {
    const tiles = photos.length <= TILE_MAX_PHOTOS;
    for (const [i, m] of photos.entries()) {
      onProgress({ phase: "signals", done: i, total: photos.length });
      try {
        signals.push(await deps.computeSignals(m, { tiles }));
      } catch {
        // fără semnale pentru poza asta
      }
    }
  }
  onProgress({ phase: "signals", done: photos.length, total: photos.length });

  // 4. Mosh din clipuri, unul câte unul.
  const videos = inWindowMedia.filter((m) => m.kind === "video").slice(0, MAX_VIDEOS);
  const videoPeaks: MoshPeak[] = [];
  if (deps.analyzeVideoMosh) {
    for (const [i, m] of videos.entries()) {
      onProgress({ phase: "videos", done: i, total: videos.length });
      try {
        const p = await deps.analyzeVideoMosh(m);
        if (p) videoPeaks.push(p);
      } catch {
        // clip ilizibil
      }
    }
  }
  onProgress({ phase: "videos", done: videos.length, total: videos.length });

  const peaks = [...livePeaks, ...videoPeaks].sort((a, b) => b.score - a.score);
  const stats = deps.buildWrappedStats(media, matches, peaks);
  onProgress({ phase: "done", done: 1, total: 1 });
  return { media, inWindowMedia, matches, signals, videoPeaks, stats };
}

/** Un set ales de mână din lineup: durează cât slotul, fără poze. */
export function matchFromSlot(slot: SetSlot): SetMatch {
  const start = new Date(slot.start);
  const end = new Date(slot.end);
  return {
    slotId: slot.id,
    artist: slot.artist,
    stageId: slot.stageId,
    day: slot.day,
    mediaIds: [],
    firstAt: start,
    lastAt: end,
    minutes: Math.max(1, Math.round((end.getTime() - start.getTime()) / 60000)),
  };
}

/** „Am ghicit bine?”: scoate ce a debifat omul, adaugă ce a ales din lineup, fără dubluri. */
export function applyEdits(matches: SetMatch[], removed: Set<string>, added: SetSlot[]): SetMatch[] {
  const kept = matches.filter((m) => !removed.has(m.slotId));
  const have = new Set(kept.map((m) => m.slotId));
  for (const s of added) if (!have.has(s.id)) {
    kept.push(matchFromSlot(s));
    have.add(s.id);
  }
  return kept.sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime());
}

export type Badge = { id: string; title: string; start: string; end: string };

/** Badge-urile câștigate: cel puțin o media cu ora în intervalul badge-ului. */
export function badgesFor(media: CapturedMedia[], badges: Badge[]): string[] {
  return badges
    .filter((b) => {
      const s = new Date(b.start).getTime();
      const e = new Date(b.end).getTime();
      return media.some((m) => m.capturedAt && m.capturedAt.getTime() >= s && m.capturedAt.getTime() <= e);
    })
    .map((b) => b.title);
}

/** Prima și ultima poză din cea mai lungă zi (pentru bara zilei). Nu amestecă zilele între ele. */
export function withDayRange(stats: WrappedStats, media: CapturedMedia[]): WrappedStats {
  const d = stats.longestDay;
  if (!d) return stats;
  const ts = media
    .filter((m) => m.capturedAt && festivalDay(m.capturedAt) === d.day)
    .map((m) => m.capturedAt!.getTime());
  if (!ts.length) return stats;
  return { ...stats, longestDay: { ...d, firstAt: new Date(Math.min(...ts)), lastAt: new Date(Math.max(...ts)) } };
}
