// B: povestea din intervalele de scenă (sesiunea AFTR importată: GPS real sau simulare GPS), pe același story ca
// Wrapped-ul din poze și din bilet. Fără poze, fără bilet fictiv, fără AI: profilul și replica se calculează local,
// din distribuția timpului (lib/stageStory.ts). Minutele pe seturi = suprapunerea reală a intervalelor cu programul,
// pe criteriul de eligibilitate din scansToMatches (fără reducerea de demo dwellMinutes). Pur, fără DOM.
import type { StoryExtras } from "@/components/story/remotion/scenes";
import { personaFromStats } from "@/lib/ai/personas";
import { FESTIVAL, FESTIVAL_BRAND } from "@/lib/festival";
import { moshKindLabel, type WrappedPeak } from "@/lib/moshRef";
import { buildSlides } from "@/lib/slides";
import { stageProfile, timeAtBucharest } from "@/lib/stageStory";
import type { StageTimeSummary } from "@/lib/stageTime";
import { stageCard } from "@/lib/stageView";
import { buildWrappedStats } from "@/lib/stats";
import { buildStoryExtras } from "@/lib/storyExtras";
import { SLOTS } from "@/lib/timetable";
import { type GateScan, scanMedia, scansToMatches, SIMULATED_LABEL, type TicketWrapped } from "@/lib/ticketWrapped";
import type { PersonaId, SetMatch, SetSlot, SlideData, WrappedStats } from "@/lib/types";
import { withDayRange } from "@/lib/wrapped/flow";

export type IntervalSource = "gps" | "replay" | "ticket";

export const SOURCE_LABEL: Record<IntervalSource, string> = {
  gps: "Estimare GPS",
  replay: "Simulare GPS",
  ticket: "Scanări simulate",
};

/**
 * Statisticile din intervale (fără poze): seturile eligibile cu minutele lor reale de suprapunere. `sets` = seturile
 * calculate de stageTime (pe porțiunile atribuite, rotunjite la final): aceleași minute ca nota de pe „Scena ta”.
 */
export function intervalStats(scans: GateScan[], sets?: SetMatch[], slots: SetSlot[] = SLOTS): WrappedStats {
  const media = scanMedia(scans);
  const matches = sets ?? scansToMatches(scans, slots);
  const base = buildWrappedStats(media, matches, []);
  return withDayRange({ ...base, photoCount: 0, videoCount: 0, undatedCount: 0, inWindowCount: 0, goldenHourCount: 0 }, media);
}

const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

/**
 * Cardul mosh din fluxurile fără poze: scorul ales de pickWrappedPeak (sesiunea tocmai încheiată sau recordul),
 * etichetat ca atare. Fără scor: cardul mosh lipsește (nu inventăm).
 */
/** Titlul cardului mosh după ce scor arată: sesiunea de acum nu e „cel mai mare mosh”. */
export const MOSH_SESSION_TITLE = "Mosh-ul tău de acum";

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
  o: {
    source: IntervalSource;
    festivalLabel: string;
    stage?: StoryExtras["stage"];
    lastLabel: string;
    /** ora ultimei ieșiri (stageTime.lastExit), în locul ultimului punct rămas în ziua de festival */
    lastValue?: string;
    /** scorul Mosh arătat e al sesiunii, nu recordul: titlul cardului se schimbă */
    moshSession?: boolean;
  },
): { slides: SlideData[]; extras: StoryExtras } {
  const slides = raw.map((s): SlideData => {
    const { quiz: _quiz, ...rest } = s;
    if (s.key === "night" && !s.aiNote) return { ...rest, sub: "Cea mai lungă zi, din intrări și ieșiri." };
    if (s.key === "mosh" && o.moshSession) return { ...rest, title: MOSH_SESSION_TITLE };
    if (s.summary) {
      return {
        ...rest,
        summary: {
          ...s.summary,
          stats: s.summary.stats.map((x) => (x.label === "Ultima poză" ? { ...x, label: o.lastLabel, value: o.lastValue || x.value } : x)),
        },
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
 * „Ultima ieșire” / „Ai plecat la” pe rezumat: cea mai târzie oră de ieșire din noapte (orele de până la 08:00 țin de
 * seara precedentă), ca pe cardul nopții și ca regula Night Shift; nu ieșirea din ultima zi calendaristică.
 */
export function latestExitClock(s: StageTimeSummary): string {
  let best = "";
  let bestKey = -1;
  for (const v of s.visits) {
    const hm = timeAtBucharest(v.out);
    const m = /^(\d{2}):(\d{2})$/.exec(hm);
    if (!m) continue;
    const h = Number(m[1]);
    const key = (h < FESTIVAL.dayEndHour ? h + 24 : h) * 60 + Number(m[2]);
    if (key > bestKey) {
      bestKey = key;
      best = hm;
    }
  }
  return best || timeAtBucharest(s.lastExit.at);
}

/** Replica de pe cardul persona în fluxurile fără poze: profilul local din vizite (lib/stageStory.ts), fără AI. */
export function profileLine(s: StageTimeSummary): string {
  const p = stageProfile(s);
  return `Pe scene: ${p.label}. ${p.line}`;
}

/**
 * Povestea GPS / simulare GPS din rezumatul stageTime: aceleași seturi și minute ca nota de pe „Scena ta”, profilul
 * local din vizite, scorul Mosh ales pe telefon (`pick`) etichetat ca sesiune sau record.
 */
export function buildIntervalStory(s: StageTimeSummary, o: { source: "gps" | "replay"; pick: WrappedPeak }): IntervalStory {
  const scans = s.visits.map((v) => ({ stageId: v.stageId, in: v.in, out: v.out }));
  const s0 = intervalStats(scans, s.sets);
  const stats: WrappedStats = { ...s0, topMosh: o.pick.peak && o.pick.peak.score >= 1 ? o.pick.peak : null };
  // tipul din cele 8 (cardul persona), din vizite, nu din scorul Mosh: un scor mare nu dă tuturor jurați același tip
  const persona = personaFromStats({ ...stats, topMosh: null }, NO_FACES);
  const festivalLabel = `${FESTIVAL_BRAND.name} · ${SOURCE_LABEL[o.source]}`;
  const raw = buildSlides(stats, persona, null, {
    festivalName: FESTIVAL_BRAND.name,
    nextEdition: FESTIVAL_BRAND.nextEdition,
  });
  // replica locală pe persona: profilul pe scene (nu e text AI: fără eticheta AI)
  const line = profileLine(s);
  const withLine = raw.map((x) => (x.key === "persona" ? { ...x, sub: line, badge: undefined } : x));
  const base = withPeakLabel(buildStoryExtras(stats, persona, FESTIVAL_BRAND.name), o.pick);
  const { slides, extras } = noPhotoStory(withLine, base, {
    source: o.source,
    festivalLabel,
    stage: stageCard(s),
    lastLabel: "Ultima ieșire",
    lastValue: latestExitClock(s),
    moshSession: o.pick.kind === "session",
  });
  return { stats, persona, slides, extras, festivalLabel };
}

/**
 * Biletul în B: aceeași poveste ca în modul bilet (persona și textele pre-generate, brățara), dar minutele pe seturi
 * vin din suprapunerea calculată de stageTime (nu din reducerea de demo dwellMinutes), ca să fie aceleași pe toate
 * cardurile și în nota de pe „Scena ta”.
 */
export function buildTicketIntervalStory(ticket: TicketWrapped, s: StageTimeSummary | null, pick: WrappedPeak): IntervalStory {
  const s0 = s ? intervalStats(ticket.scans, s.sets) : ticket.stats;
  const stats: WrappedStats = { ...s0, topMosh: pick.peak && pick.peak.score >= 1 ? pick.peak : null };
  const festivalLabel = `${FESTIVAL_BRAND.name} · ${SIMULATED_LABEL}`;
  const raw = buildSlides(
    stats,
    ticket.persona,
    { personaLine: ticket.ai.personaLine, captions: ticket.ai.captions },
    { festivalName: FESTIVAL_BRAND.name, nextEdition: FESTIVAL_BRAND.nextEdition, badges: ticket.badges, wristband: ticket.wristband },
  ).map((x): SlideData => (x.key === "wristband" ? { ...x, badge: SIMULATED_LABEL } : x));
  const base = withPeakLabel(buildStoryExtras(stats, ticket.persona, FESTIVAL_BRAND.name), pick);
  const { slides, extras } = noPhotoStory(raw, base, {
    source: "ticket",
    festivalLabel,
    stage: s ? stageCard(s) : undefined,
    lastLabel: "Ai plecat la",
    lastValue: s ? latestExitClock(s) : undefined,
    moshSession: pick.kind === "session",
  });
  return { stats, persona: ticket.persona, slides, extras, festivalLabel };
}
