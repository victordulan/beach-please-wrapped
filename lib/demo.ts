// Wrapped demo (date fictive din data/demo-wrapped.json), pentru preview și ca plasă de siguranță pe scenă.
import demo from "@/data/demo-wrapped.json";
import { FESTIVAL_BRAND, MAIN_STAGE_ID } from "@/lib/festival";
import { SIMULATED_LABEL } from "@/lib/simulated";
import type { WrappedAI } from "@/lib/ai/schema";
import type { SlideAIText } from "@/lib/slides";
import { slotById } from "@/lib/timetable";
import type { MoshPeak, SetMatch, WrappedStats } from "@/lib/types";

type Raw = typeof demo.stats;
type RawSet = Omit<SetMatch, "firstAt" | "lastAt"> & { firstAt: string; lastAt: string };

/**
 * Seturile demo din JSON. Cu mai multe seturi (JSON-ul nou de la L2, #9): exact cele din JSON.
 * Cu unul singur (JSON-ul vechi): 14 copii eșalonate la 45 min, ca story-ul să arate ore diferite.
 */
export function reviveSets(raw: RawSet[]): SetMatch[] {
  if (raw.length > 1) return raw.map((s) => ({ ...s, firstAt: new Date(s.firstAt), lastAt: new Date(s.lastAt) }));
  const baseSet = raw[0];
  const t0 = new Date("2026-07-10T17:30:00+03:00").getTime();
  return Array.from({ length: 14 }, (_, k) => ({
    ...baseSet,
    slotId: `${baseSet.slotId}${k}`,
    firstAt: new Date(t0 + k * 45 * 60_000),
    lastAt: new Date(t0 + k * 45 * 60_000 + baseSet.minutes * 60_000),
  }));
}

function revive(raw: Raw): WrappedStats {
  const sets = reviveSets(raw.sets as RawSet[]);
  const shot = (s: { at: string; label: string }) => ({ at: new Date(s.at), label: s.label });
  // sesiune fictivă, plauzibilă (Mod buzunar), ca demo-ul să arate „14 min în pit · 38 s · 6 valuri” (moshMore)
  const session = { measuredMs: 14 * 60_000, longestMoshMs: 38_000, waves: 6, peak: raw.topMosh.score, gaps: [], gapCount: 0 };
  const topMosh = { ...raw.topMosh, at: new Date(raw.topMosh.at), source: "live", session } as MoshPeak;
  return {
    ...raw,
    sets,
    latestShot: shot(raw.latestShot),
    earliestShot: shot(raw.earliestShot),
    topMosh,
  };
}

export const DEMO = {
  // numele vine dintr-un singur loc, data/festival.json (#12): „Demo Fest” = editezi un fișier
  festivalName: FESTIVAL_BRAND.name,
  nextEdition: FESTIVAL_BRAND.nextEdition,
  presaleUrl: FESTIVAL_BRAND.presaleUrl,
  badges: demo.badges,
  stats: revive(demo.stats),
};

/**
 * Art. 9.2: datele demo sunt fictive, deci story-ul demo poartă eticheta peste tot unde apare numele festivalului,
 * ca Wrapped-ul din bilet (lib/ticketStory, festivalLabel): pastila din footer-ul fiecărui slide (extras.festival),
 * footer-ul fiecărui PNG și textul de share (festivalName dat lui StoryScreen). buildSlides primește în continuare
 * DEMO.festivalName: titlul cardului-rezumat și outro-ul rămân scurte.
 */
export const DEMO_FESTIVAL_LABEL = `${DEMO.festivalName} · ${SIMULATED_LABEL}`;

/**
 * e2e W3: o singură cheie pentru textul AI al demo-ului, legată de statisticile FICTIVE, nu de vârful de mosh al
 * telefonului. Înainte cheia era `bpw.demoAI.<scorul live>`: după o probă în Mosh Mode, demo-ul pornea iar „rece”.
 * Valoarea = cheia veche fără vârf live, deci textul pus în cache la repetiție e folosit direct.
 */
export const DEMO_AI_KEY = `bpw.demoAI.${DEMO.stats.topMosh?.score ?? 0}`;

type Rng = () => number;
const MIN = 60_000;
/** Întreg în [lo, hi], cu capetele incluse (rng în [0, 1)). */
const randInt = (rng: Rng, lo: number, hi: number) => lo + Math.min(hi - lo, Math.floor(Math.max(0, rng()) * (hi - lo + 1)));

/**
 * Punctul 5 (Victor, 12 dec): în „Vezi un Wrapped demo” nu mai stai tot setul. Minute aleatorii între 15 și
 * (setul întreg − 7); la un set scurt (< 22 min), min(15, len − 7) .. len − 7, niciodată sub 5.
 */
export function demoSetBounds(setLen: number): [number, number] {
  const hi = Math.max(5, Math.floor(setLen) - 7);
  return [Math.min(15, hi), hi];
}

/**
 * Minutele unui set din demo, din programul real (lungimea slotului). Sosirea (firstAt) rămâne cea din JSON cât
 * încape în set; lastAt = firstAt + minute, ca ceasul, ziua și „La concerte” să spună aceeași cifră.
 */
function randomizeSet(x: SetMatch, rng: Rng): SetMatch {
  const slot = slotById(x.slotId);
  const start = slot ? new Date(slot.start).getTime() : NaN;
  const end = slot ? new Date(slot.end).getTime() : NaN;
  const len = Number.isFinite(start) && Number.isFinite(end) ? (end - start) / MIN : x.minutes + 7;
  const [lo, hi] = demoSetBounds(len);
  const minutes = randInt(rng, lo, hi);
  let first = x.firstAt.getTime();
  if (Number.isFinite(end)) first = Math.max(Math.min(first, end - minutes * MIN), start);
  return { ...x, firstAt: new Date(first), lastAt: new Date(first + minutes * MIN), minutes };
}

/** Primii doi artiști (minute adunate pe artist) la egalitate: quiz-ul de pe seturi n-ar avea un răspuns clar. */
function topTie(sets: SetMatch[]): boolean {
  const by = new Map<string, number>();
  for (const x of sets) by.set(x.artist, (by.get(x.artist) ?? 0) + x.minutes);
  const [a, b] = [...by.values()].sort((p, q) => q - p);
  return b !== undefined && a === b;
}

/** Punctul 6: scorul de mosh din demo, regenerat la fiecare rulare. */
export const DEMO_MOSH_MIN = 35;
export const DEMO_MOSH_MAX = 95;
/** Pragul din personaFromStats (lib/ai/personas.ts): de aici persona e mosh_pit_menace. */
const MOSH_PERSONA_MIN = 85;
/** Scorul trimis la AI în „bucket-ul” mic: persona AI = persona locală, iar cheia e una singură (cache cald). */
const DEMO_AI_LOW_SCORE = 60;
/** AI-ul a scris pentru un scor; dacă cel de pe ecran e mai departe de atât, caption-ul de mosh se golește. */
const MOSH_CAPTION_TOLERANCE = 12;

/** Vârful în g crește cu scorul: 94 → 4,8 g, ca în JSON (aceeași proporție). */
function demoPeakG(score: number): number {
  const base = DEMO.stats.topMosh;
  const ratio = base && base.score > 0 && base.peakG > 0 ? base.peakG / base.score : 4.8 / 94;
  return Math.round(score * ratio * 10) / 10;
}

function withScore(stats: WrappedStats, score: number, peakG?: number): WrappedStats {
  const m = stats.topMosh as (MoshPeak & { session?: Record<string, unknown> }) | null;
  if (!m) return stats;
  const topMosh = { ...m, score, ...(peakG !== undefined ? { peakG } : {}), ...(m.session ? { session: { ...m.session, peak: score } } : {}) };
  return { ...stats, topMosh: topMosh as MoshPeak };
}

/** Cheile textului AI din demo: bucket-ul mare (cheia veche, `bpw.demoAI.94`) și cel mic. Pentru încălzirea cache-ului. */
export function demoAIBuckets(): { key: string; aiStats: WrappedStats }[] {
  return [
    { key: DEMO_AI_KEY, aiStats: DEMO.stats },
    { key: `bpw.demoAI.${DEMO_AI_LOW_SCORE}`, aiStats: withScore(DEMO.stats, DEMO_AI_LOW_SCORE) },
  ];
}

/**
 * Ce intră în demo. Minutele pe set și scorul de mosh sunt aleatorii la fiecare rulare (punctele 5 și 6); DEMO
 * rămâne fix (/qa/story). Un vârf real din Mosh Mode (pitch) câștigă în fața scorului aleatoriu.
 * AI-ul primește statisticile fictive cu scorul bucket-ului (94 sau 60): persona AI = persona locală, iar
 * `scoreSwap` spune ce cifră din textul AI se înlocuiește cu scorul de pe ecran (demoSlideAI).
 */
export function demoRun(live: MoshPeak | undefined, rng: Rng = Math.random) {
  let sets = DEMO.stats.sets.map((x) => randomizeSet(x, rng));
  // egalitate pe locul 1 (minute pe artist) = fără quiz (lib/slides.ts setsQuiz): rearuncăm, de cel mult 8 ori
  for (let k = 0; k < 8 && topTie(sets); k++) sets = DEMO.stats.sets.map((x) => randomizeSet(x, rng));
  // ca în lib/stats.ts: artistul de top = cele mai multe poze, apoi minute; scena principală = Σ minute acolo
  const ranked = [...sets].sort((a, b) => b.mediaIds.length - a.mediaIds.length || b.minutes - a.minutes);
  let stats: WrappedStats = {
    ...DEMO.stats,
    sets,
    topArtist: ranked[0]?.artist ?? DEMO.stats.topArtist,
    mainStageMinutes: sets.filter((x) => x.stageId === MAIN_STAGE_ID).reduce((n, x) => n + x.minutes, 0),
  };
  if (live) {
    const aiScore = DEMO.stats.topMosh?.score ?? 0;
    return {
      stats: { ...stats, topMosh: live } as WrappedStats,
      aiStats: DEMO.stats,
      aiKey: DEMO_AI_KEY,
      liveMosh: true,
      scoreSwap: { from: aiScore, to: Math.round(live.score) },
    };
  }
  const score = randInt(rng, DEMO_MOSH_MIN, DEMO_MOSH_MAX);
  stats = withScore(stats, score, demoPeakG(score));
  const [hiBucket, loBucket] = demoAIBuckets();
  const bucket = score >= MOSH_PERSONA_MIN ? hiBucket : loBucket;
  return {
    stats,
    aiStats: bucket.aiStats,
    aiKey: bucket.key,
    liveMosh: false,
    scoreSwap: { from: bucket.aiStats.topMosh?.score ?? 0, to: score },
  };
}

/** Scorul scris de AI → scorul de pe ecran, doar ca număr de sine stătător („94”, nu „194” sau „9,4”). */
function swapScore(text: string, swap: { from: number; to: number }): string {
  if (swap.from === swap.to || !text) return text;
  return text.replace(new RegExp(`(?<![\\d.,])${swap.from}(?![\\d]|[.,]\\d)`, "g"), String(swap.to));
}

/**
 * Textul AI e scris pentru scorul fictiv al bucket-ului: cifra lui se înlocuiește cu scorul de pe ecran. Cu un vârf
 * live sau cu un scor departe de cel scris de AI, caption-ul de mosh se golește (tonul n-ar mai bate) și slide-ul
 * de mosh își scrie textul local („Vârf de N g.” sau melodia).
 */
export function demoSlideAI(ai: WrappedAI | null, liveMosh: boolean, swap?: { from: number; to: number }): SlideAIText {
  if (!ai) return null;
  const sw = swap ?? { from: 0, to: 0 };
  const far = !!swap && Math.abs(swap.to - swap.from) > MOSH_CAPTION_TOLERANCE;
  const captions = Object.fromEntries(
    Object.entries(ai.captions).map(([k, v]) => [k, typeof v === "string" ? swapScore(v, sw) : v]),
  ) as WrappedAI["captions"];
  if (liveMosh || far) captions.mosh = "";
  return { personaLine: ai.personaLine ? swapScore(ai.personaLine, sw) : ai.personaLine, captions };
}
