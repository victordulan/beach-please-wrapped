// B: povestea din intervalele de scenă (sesiunea AFTR importată: GPS real sau simulare GPS), pe același story ca
// Wrapped-ul din poze și din bilet. Fără poze, fără bilet fictiv, fără AI: profilul și replica se calculează local,
// din distribuția timpului (lib/stageStory.ts). Minutele pe seturi = suprapunerea reală a intervalelor cu programul,
// pe criteriul de eligibilitate din scansToMatches (fără reducerea de demo dwellMinutes). Pur, fără DOM.
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { personaFromStats } from "@/lib/ai/personas";
import { FESTIVAL_BRAND } from "@/lib/festival";
import { moshKindLabel, type WrappedPeak } from "@/lib/moshRef";
import { buildSlides } from "@/lib/slides";
import { buildWrappedStats } from "@/lib/stats";
import { buildStoryExtras } from "@/lib/storyExtras";
import { SLOTS } from "@/lib/timetable";
import { type GateScan, scanMedia, scansToMatches } from "@/lib/ticketWrapped";
import type { PersonaId, SetSlot, SlideData, WrappedStats } from "@/lib/types";
import { withDayRange } from "@/lib/wrapped/flow";

export type IntervalSource = "gps" | "replay" | "ticket";

export const SOURCE_LABEL: Record<IntervalSource, string> = {
  gps: "Estimare GPS",
  replay: "Simulare GPS",
  ticket: "Scanări simulate",
};

/** Statisticile din intervale (fără poze): seturile eligibile cu minutele lor reale de suprapunere. */
export function intervalStats(scans: GateScan[], slots: SetSlot[] = SLOTS): WrappedStats {
  const media = scanMedia(scans);
  const matches = scansToMatches(scans, slots);
  const base = buildWrappedStats(media, matches, []);
  return withDayRange({ ...base, photoCount: 0, videoCount: 0, undatedCount: 0, inWindowCount: 0, goldenHourCount: 0 }, media);
}

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

/**
 * Cardul mosh din fluxurile fără poze: scorul ales de pickWrappedPeak (sesiunea tocmai încheiată sau recordul),
 * etichetat ca atare. Fără scor: cardul mosh lipsește (nu inventăm).
 */
export function withPeakLabel(x: StoryExtras, pick: WrappedPeak): StoryExtras {
  if (!x.mosh || x.mosh.variant === "empty" || !pick.kind) return x;
  const label = moshKindLabel(pick.kind);
  return { ...x, mosh: { ...x.mosh, eyebrow: x.mosh.eyebrow ? `${label} · ${x.mosh.eyebrow}` : label } };
}

/**
 * Post-procesarea comună fluxurilor fără poze (bilet, GPS, simulare): fără quiz și fără ghicitoarea „ultima poză”,
 * „Ultima ieșire” în loc de „Ultima poză”, propoziția nopții fără poze, sursa pe extras (etichetele „din orele
 * pozelor” devin „din intervalele GPS” etc.) și cardul „Scena ta”.
 */
export function noPhotoStory(
  raw: SlideData[],
  base: StoryExtras,
  o: { source: IntervalSource; festivalLabel: string; stage?: StoryExtras["stage"]; lastLabel: string },
): { slides: SlideData[]; extras: StoryExtras } {
  const slides = raw.map((s): SlideData => {
    const { quiz: _quiz, ...rest } = s;
    if (s.key === "night" && !s.aiNote) return { ...rest, sub: "Cea mai lungă zi, din intrări și ieșiri." };
    if (s.summary) {
      return {
        ...rest,
        summary: { ...s.summary, stats: s.summary.stats.map((x) => (x.label === "Ultima poză" ? { ...x, label: o.lastLabel } : x)) },
      };
    }
    return rest;
  });
  const day = base.day && { ...base.day, firstWord: "prima intrare" };
  const night = base.night && { ...base.night, guess: undefined };
  const extras: StoryExtras = { ...base, day, night, festival: o.festivalLabel, source: o.source };
  if (o.stage && o.stage.rows.length) extras.stage = o.stage;
  return { slides, extras };
}

export type IntervalStory = { stats: WrappedStats; persona: PersonaId; slides: SlideData[]; extras: StoryExtras; festivalLabel: string };

/**
 * Povestea GPS / simulare GPS. `scans` = intervalele validate ale sursei (doar scenele festivalului), `stage` = cardul
 * calculat de stageView, `line` = replica locală (fără AI), `pick` = scorul Mosh ales pe telefon.
 */
export function buildIntervalStory(
  scans: GateScan[],
  o: { source: "gps" | "replay"; stage?: StoryExtras["stage"]; line: string | null; pick: WrappedPeak },
): IntervalStory {
  const s0 = intervalStats(scans);
  const stats: WrappedStats = { ...s0, topMosh: o.pick.peak && o.pick.peak.score >= 1 ? o.pick.peak : null };
  // profilul din vizite, nu din scorul Mosh: un scor mare nu dă tuturor jurați același tip
  const persona = personaFromStats({ ...stats, topMosh: null }, NO_FACES);
  const festivalLabel = `${FESTIVAL_BRAND.name} · ${SOURCE_LABEL[o.source]}`;
  const raw = buildSlides(stats, persona, null, {
    festivalName: FESTIVAL_BRAND.name,
    nextEdition: FESTIVAL_BRAND.nextEdition,
  });
  // replica locală pe persona (nu e text AI: fără eticheta AI)
  const withLine = o.line ? raw.map((s) => (s.key === "persona" ? { ...s, sub: o.line!, badge: undefined } : s)) : raw;
  const base = withPeakLabel(buildStoryExtras(stats, persona, FESTIVAL_BRAND.name), o.pick);
  const { slides, extras } = noPhotoStory(withLine, base, { source: o.source, festivalLabel, stage: o.stage, lastLabel: "Ultima ieșire" });
  return { stats, persona, slides, extras, festivalLabel };
}
