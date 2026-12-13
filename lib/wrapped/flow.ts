// Orchestratorul fluxului Wrapped (Task 4 + legarea Task 5 și 7).
// Primește funcțiile ca parametri: citirea orei și statisticile vin de la laptopul 2 (Task 3),
// semnalele și mosh-ul din clipuri de la laptopul 1. Totul rulează pe telefon, fișier cu fișier.
import { festivalDay } from "@/lib/festival";
import { matchFromTimes } from "@/lib/timetable";
import type { CapturedMedia, MoshPeak, PhotoSignals, SetMatch, SetSlot, WrappedStats } from "@/lib/types";

export type PipelineDeps = {
  readCapturedAt: (file: File) => Promise<CapturedMedia>;
  inWindow: (at: Date) => boolean;
  matchMedia: (media: { id: string; capturedAt: Date | null }[]) => SetMatch[];
  buildWrappedStats: (media: CapturedMedia[], matches: SetMatch[], peaks: MoshPeak[]) => WrappedStats;
  computeSignals?: (media: CapturedMedia, opts?: { tiles?: boolean }) => Promise<PhotoSignals>;
  /** `signal` primește abort când bugetul clipurilor expiră: clipul se oprește și își eliberează <video>-ul. */
  analyzeVideoMosh?: (media: CapturedMedia, signal?: AbortSignal) => Promise<MoshPeak | null>;
  /**
   * Așteaptă detectorul de fețe înainte să pornească bugetul semnalelor (W2): pe wifi lent, încărcarea lui
   * (model + wasm) mânca tot bugetul de 5 s și story-ul rămânea fără colaj. Plafonat cu PREPARE_SIGNALS_MS.
   */
  prepareSignals?: () => Promise<unknown>;
  /** ceasul (ms); implicit performance.now. Injectat în teste. */
  now?: () => number;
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
/** Plafoane pe faze, ca procesarea să nu depindă de câte clipuri lungi are omul în galerie (review #2). */
export const SIGNALS_BUDGET_MS = 5000; // persona are nevoie de un eșantion, nu de toate pozele
export const VIDEO_BUDGET_MS = 20_000; // peste atât, restul clipurilor se sar
export const PREPARE_SIGNALS_MS = 9000; // detectorul are deja propriul plafon de 8 s; ăsta e doar plasa
/** Sub scorul ăsta, un clip nu e „mosh” (un cadru static dă 0): fără slide „Cel mai mare mosh: 0” (W8). */
export const MIN_VIDEO_MOSH_SCORE = 1;

/** Ordine în care orice început al listei e răspândit pe toată lista (van der Corput, baza 2). */
export function spreadOrder(n: number): number[] {
  let p = 1;
  while (p < n) p *= 2;
  const out: number[] = [];
  for (let k = 0; k < p; k++) {
    let r = 0;
    for (let b = 1, x = k; b < p; b *= 2, x >>= 1) r = r * 2 + (x & 1);
    if (r < n) out.push(r);
  }
  return out;
}

/** `p` sau null dacă trec `ms` (fără timer rămas agățat). Cu `signal` abortat, respinge imediat (AbortError). */
function within<T>(p: Promise<T>, ms: number, signal?: AbortSignal): Promise<T | null> {
  let id: ReturnType<typeof setTimeout> | undefined;
  let onAbort: (() => void) | undefined;
  const aborted = new Promise<never>((_, reject) => {
    if (!signal) return;
    onAbort = () => reject(signal.reason);
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
  });
  return Promise.race([p, aborted, new Promise<null>((r) => (id = setTimeout(() => r(null), Math.max(0, ms))))]).finally(() => {
    clearTimeout(id);
    if (onAbort) signal?.removeEventListener("abort", onAbort);
  });
}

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
  /** W9: omul a plecat de pe pagină → oprim munca (respinge cu AbortError între pași și în bucle). */
  signal?: AbortSignal,
): Promise<PipelineResult> {
  const check = () => signal?.throwIfAborted();
  // 1. Ora fiecărui fișier, pe rând (iPhone închide pagina la multe decodări deodată).
  const media: CapturedMedia[] = [];
  for (const [i, f] of files.entries()) {
    check();
    onProgress({ phase: "times", done: i, total: files.length });
    try {
      media.push(await deps.readCapturedAt(f));
    } catch {
      // fișier stricat sau format necunoscut: îl sărim
    }
    if (i % 10 === 9) await tick();
  }
  check();
  onProgress({ phase: "times", done: files.length, total: files.length });

  // 2. Potrivirea pe seturi, doar pentru ce e în fereastra festivalului.
  // Aceeași regulă ca statisticile (W3): fereastra și o zi de festival (08:00–12:00 nu e a nicio zi),
  // altfel ecranul de confirmare număra poze pe care intro-ul le arăta apoi drept „0 poze”.
  const inWindowMedia = media.filter((m) => m.capturedAt && deps.inWindow(m.capturedAt) && festivalDay(m.capturedAt) !== null);
  const matches = deps.matchMedia(inWindowMedia.map((m) => ({ id: m.id, capturedAt: m.capturedAt })));

  // 3. Semnalele pozelor (fețe, lumină, claritate).
  const photos = sample(
    inWindowMedia.filter((m) => m.kind === "photo"),
    MAX_SIGNAL_PHOTOS,
  );
  const signals: PhotoSignals[] = [];
  const now = deps.now ?? (() => performance.now());
  if (deps.computeSignals && photos.length) {
    const tiles = photos.length <= TILE_MAX_PHOTOS;
    if (deps.prepareSignals) {
      onProgress({ phase: "signals", done: 0, total: photos.length });
      try {
        await within(deps.prepareSignals(), PREPARE_SIGNALS_MS, signal);
      } catch {
        check(); // detectorul n-a mers: semnalele ies fără fețe (abortul trece mai departe)
      }
    }
    const t0 = now();
    // în ordine „răspândită”: dacă bugetul se termină, eșantionul acoperă tot festivalul, nu doar începutul
    for (const [i, k] of spreadOrder(photos.length).entries()) {
      check();
      const left = SIGNALS_BUDGET_MS - (now() - t0);
      if (left <= 0) break;
      onProgress({ phase: "signals", done: i, total: photos.length });
      try {
        // plafonat cu ce a rămas din buget: o poză la care decodarea sau detectorul se blochează nu oprește fluxul
        const s = await within(deps.computeSignals(photos[k], { tiles }), left, signal);
        if (s) signals.push(s);
      } catch {
        check(); // abortul trece mai departe; orice altă eroare = fără semnale pentru poza asta
      }
    }
  }
  onProgress({ phase: "signals", done: photos.length, total: photos.length });

  // 4. Mosh din clipuri, unul câte unul.
  const videos = inWindowMedia.filter((m) => m.kind === "video").slice(0, MAX_VIDEOS);
  const videoPeaks: MoshPeak[] = [];
  if (deps.analyzeVideoMosh) {
    const t0 = now();
    for (const [i, m] of videos.entries()) {
      check();
      const left = VIDEO_BUDGET_MS - (now() - t0);
      if (left <= 0) break;
      onProgress({ phase: "videos", done: i, total: videos.length });
      const ac = new AbortController();
      const stop = () => ac.abort();
      signal?.addEventListener("abort", stop, { once: true });
      try {
        const p = await within(deps.analyzeVideoMosh(m, ac.signal), left, signal);
        if (p && p.score >= MIN_VIDEO_MOSH_SCORE) videoPeaks.push(p);
      } catch {
        check(); // abortul trece mai departe; altfel clip ilizibil
      } finally {
        signal?.removeEventListener("abort", stop);
        ac.abort(); // dacă `within` a renunțat, clipul se oprește și eliberează <video>-ul (iPhone)
      }
    }
  }
  check();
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

/** Schimbările de scenă de pe „Am ghicit bine?”: slotId-ul găsit de noi → setul ales de om, care cânta în același timp. */
export type SetSwaps = Record<string, SetSlot>;

/**
 * „sau X pe altă scenă?”: pozele setului făcute cât cânta X trec la X (restul rămân unde erau). Setul rămas fără poze
 * dispare; dacă X era deja găsit, pozele se adună. Prima/ultima poză și minutele se refac (matchFromTimes).
 */
export function applySwaps(matches: SetMatch[], swaps: SetSwaps, media: { id: string; capturedAt: Date | null }[]): SetMatch[] {
  const entries = Object.entries(swaps).filter(([from, to]) => to && to.id !== from);
  if (!entries.length) return matches;
  const times = new Map<string, number>();
  for (const m of media) if (m.capturedAt && !Number.isNaN(m.capturedAt.getTime())) times.set(m.id, m.capturedAt.getTime());
  const out = new Map(matches.map((m) => [m.slotId, m]));
  const items = (m: SetMatch) => m.mediaIds.filter((id) => times.has(id)).map((id) => ({ id, t: times.get(id)! }));
  let changed = false;
  for (const [from, to] of entries) {
    const orig = matches.find((m) => m.slotId === from);
    const cur = out.get(from);
    if (!orig || !cur) continue;
    const [s, e] = [new Date(to.start).getTime(), new Date(to.end).getTime()];
    const moving = items(orig).filter((i) => i.t >= s && i.t <= e && cur.mediaIds.includes(i.id));
    if (!moving.length) continue;
    changed = true;
    const gone = new Set(moving.map((i) => i.id));
    const rest = items(cur).filter((i) => !gone.has(i.id));
    if (rest.length) out.set(from, matchFromTimes({ ...cur, id: cur.slotId }, rest));
    else out.delete(from);
    const there = out.get(to.id);
    out.set(to.id, matchFromTimes(to, [...(there ? items(there) : []), ...moving]));
  }
  if (!changed) return matches;
  return [...out.values()].sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime());
}

/**
 * „Am ghicit bine?”: scoate ce a debifat omul, mută pozele pe scena aleasă (swaps), adaugă ce a ales din lineup,
 * fără dubluri. `media` (id + ora) e nevoie doar pentru swaps.
 */
export function applyEdits(
  matches: SetMatch[],
  removed: Set<string>,
  added: SetSlot[],
  swaps: SetSwaps = {},
  media: { id: string; capturedAt: Date | null }[] = [],
): SetMatch[] {
  const kept = applySwaps(
    matches.filter((m) => !removed.has(m.slotId)),
    Object.fromEntries(Object.entries(swaps).filter(([from]) => !removed.has(from))),
    media,
  ).slice();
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
