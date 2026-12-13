// Din rezultatul procesării → slide-urile story-ului: persona, textele AI (cu fallback local), colaj, badge-uri.
import badgesData from "@/data/badges.json";
import { AI_IMAGES_ENABLED, fetchWrappedAI, toAnalyzeStats } from "@/lib/ai/client";
import { MAX_IMAGES } from "@/lib/ai/guards";
import { personaFromStats } from "@/lib/ai/personas";
import type { WrappedAI } from "@/lib/ai/schema";
import { DEMO } from "@/lib/demo";
import { downscaleToJpegBase64, shrinkToJpeg } from "@/lib/media/downscale";
import { pickCollage, summarizeSignals } from "@/lib/media/signalsPure";
import { buildSlides } from "@/lib/slides";
import { aiMomentsOf } from "@/lib/storyExtras";
import type { CapturedMedia, MoshPeak, PersonaId, PhotoSignals, SetMatch, SlideData, WrappedStats } from "@/lib/types";
import { type Badge, badgesFor, sample, withDayRange } from "@/lib/wrapped/flow";

const BADGES = badgesData as Badge[];
const AI_WAIT_TEXT_MS = 9000;
const AI_WAIT_IMAGES_MS = 15000;
const MAX_AI_IMAGES = MAX_IMAGES;

export const META = { festivalName: DEMO.festivalName, nextEdition: DEMO.nextEdition, presaleUrl: DEMO.presaleUrl };

export type StoryInput = {
  media: CapturedMedia[];
  inWindowMedia: CapturedMedia[];
  matches: SetMatch[];
  signals: PhotoSignals[];
  peaks: MoshPeak[];
  buildWrappedStats: (media: CapturedMedia[], matches: SetMatch[], peaks: MoshPeak[]) => WrappedStats;
  consentImages: boolean;
  wristband?: { entries: number; topUps: number; topSpend?: string | null } | null; // Task 9 Step 2
  onStatus?: (s: string) => void;
};

/** `aiMoments`: momentele concrete scrise de AI (cardul „Festivalul tău, povestit de AI”); lipsesc fără AI. */
export type StoryOutput = { slides: SlideData[]; stats: WrappedStats; persona: PersonaId; ai: WrappedAI | null; aiMoments?: string[] };

const timeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<null>((r) => setTimeout(() => r(null), ms))]);

/** Treapta 2: poze micșorate, cu fețele blurate. Dacă una nu poate fi blurată, nu trimitem niciuna. */
async function imagesForAI(candidates: CapturedMedia[], onStatus?: (s: string) => void): Promise<{ ids: string[]; b64: string[] } | null> {
  const ids: string[] = [];
  const b64: string[] = [];
  for (const [i, m] of candidates.entries()) {
    onStatus?.(`Micșorăm și blurăm fețele (${i + 1}/${candidates.length})…`);
    try {
      b64.push(await downscaleToJpegBase64(m.file));
      ids.push(m.id);
    } catch {
      return null;
    }
  }
  return { ids, b64 };
}

/** Badge-ul stă pe slide-ul „cea mai lungă zi”: îl dăm doar din pozele acelei zile (QA: badge-ul venea din altă zi). */
function nightMedia(stats: { longestDay: { firstAt?: Date; lastAt?: Date } | null }, media: StoryInput["inWindowMedia"]) {
  const d = stats.longestDay;
  if (!d?.firstAt || !d.lastAt) return media;
  const [a, b] = [d.firstAt.getTime(), d.lastAt.getTime()];
  return media.filter((m) => m.capturedAt && m.capturedAt.getTime() >= a && m.capturedAt.getTime() <= b);
}

/**
 * W2: badge-urile câștigate oriunde (spec: oricine are poze în interval primește badge-ul). Cele din cea mai lungă zi
 * stau pe slide-ul zilei; celelalte nu se mai pierd, merg pe slide-ul seturilor.
 */
export function splitBadges(
  stats: { longestDay: { firstAt?: Date; lastAt?: Date } | null },
  media: StoryInput["inWindowMedia"],
  badges: Badge[] = BADGES,
): { night: string[]; other: string[] } {
  const night = badgesFor(nightMedia(stats, media), badges);
  return { night, other: badgesFor(media, badges).filter((b) => !night.includes(b)) };
}

export async function generateStory(inp: StoryInput): Promise<StoryOutput> {
  const stats = withDayRange(inp.buildWrappedStats(inp.media, inp.matches, inp.peaks), inp.inWindowMedia);
  const sig = summarizeSignals(inp.signals);
  const localPersona = personaFromStats(stats, sig);
  const photos = inp.inWindowMedia.filter((m) => m.kind === "photo");
  let collageIds = pickCollage(inp.inWindowMedia, inp.signals, inp.matches);

  // Treapta 2 doar cu flag + bifă: întâi pozele din colaj, apoi un eșantion din restul.
  let sent: { ids: string[]; b64: string[] } | null = null;
  if (AI_IMAGES_ENABLED && inp.consentImages && photos.length) {
    const rest = sample(
      photos.filter((m) => !collageIds.includes(m.id)),
      MAX_AI_IMAGES - collageIds.length,
    );
    const byId = new Map(photos.map((m) => [m.id, m]));
    const cands = [...collageIds.map((id) => byId.get(id)!).filter(Boolean), ...rest].slice(0, MAX_AI_IMAGES);
    sent = await imagesForAI(cands, inp.onStatus);
  }

  inp.onStatus?.("Îți scriem Wrapped-ul…");
  const req = toAnalyzeStats(stats, localPersona, sig);
  const ai = await timeout(fetchWrappedAI(req, sent?.b64), sent ? AI_WAIT_IMAGES_MS : AI_WAIT_TEXT_MS);

  if (sent && ai?.highlightIndexes?.length) {
    const picked = ai.highlightIndexes.map((k) => sent.ids[k]).filter((x): x is string => !!x);
    if (picked.length >= 3) collageIds = [...new Set(picked)].slice(0, 6);
  }
  // Colajul: micșorăm pozele una câte una (niciodată toate originalele în memorie deodată).
  const byId = new Map(inp.media.map((m) => [m.id, m]));
  inp.onStatus?.("Pregătim colajul…");
  const collage: Blob[] = [];
  for (const id of collageIds) {
    const f = byId.get(id)?.file;
    const small = f ? await shrinkToJpeg(f) : null;
    if (small) collage.push(small);
  }

  const persona = ai?.persona ?? localPersona;
  const badges = splitBadges(stats, inp.inWindowMedia);
  // personaLine „” = replica n-a trecut verificarea faptelor pe server: textul local, fără eticheta AI
  const slides = buildSlides(stats, persona, ai ? { personaLine: ai.personaLine || null, captions: ai.captions } : null, {
    festivalName: META.festivalName,
    nextEdition: META.nextEdition,
    badges: badges.night,
    otherBadges: badges.other,
    collage,
    wristband: inp.wristband ?? null,
  });
  const aiMoments = aiMomentsOf(ai);
  return { slides, stats, persona, ai, ...(aiMoments ? { aiMoments } : {}) };
}
