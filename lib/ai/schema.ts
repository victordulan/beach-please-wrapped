import { z } from "zod";
import { PERSONA_IDS } from "@/lib/ai/personas";

const caption = z.string().max(80);

/** Lungimea maximă a unui moment AI (promptul cere ≤ 90; peste 120 îl aruncăm, nu îl tăiem la jumătatea faptului). */
export const MAX_MOMENT_CHARS = 120;

// ── stats.moments (lib/ai/moments.ts momentsPayload): doar cifre, ore HH:MM, zile ale săptămânii și nume din program ──
const hhmm = z.string().max(5);
const day = z.string().max(20);
const artist = z.string().max(80);
export const MomentsPayload = z.object({
  setsCount: z.number().int().min(0).max(500),
  daysCount: z.number().int().min(0).max(5),
  firstSet: z.object({ artist, day: day.nullable(), firstPhoto: hhmm }).nullable(),
  topSets: z.array(z.object({ artist, minutes: z.number().int().min(0).max(2000), day: day.nullable(), firstPhoto: hhmm })).max(3),
  lastShot: z.object({ day: day.nullable(), at: hhmm, artist: artist.nullable() }).nullable(),
  longestDay: z.object({ day: day.nullable(), hours: z.number().min(0).max(48), from: hhmm.nullable(), to: hhmm.nullable() }).nullable(),
  mosh: z
    .object({
      score: z.number().int().min(0).max(100),
      day: day.nullable(),
      at: hhmm.nullable(),
      artist: artist.nullable(),
      song: z.string().max(120).nullable(),
      songEstimated: z.boolean(),
    })
    .nullable(),
  goldenHour: z.number().int().min(0).max(100_000),
});
export type MomentsPayload = z.infer<typeof MomentsPayload>;

export const PHOTO_TAGS = ["crowd", "stage", "sunset", "beach", "night", "pit"] as const;

export const WrappedAI = z.object({
  persona: z.enum(PERSONA_IDS),
  personaLine: z.string().max(90),
  captions: z.object({
    intro: caption,
    sets: caption,
    night: caption,
    mosh: caption,
    moments: caption,
    outro: caption,
  }),
  // doar în treapta 2 (poze)
  photoTags: z.array(z.object({ index: z.number().int(), tags: z.array(z.enum(PHOTO_TAGS)) })).optional(),
  highlightIndexes: z.array(z.number().int()).min(4).max(6).optional(),
  /**
   * Juriu, 13 dec: 2–3 momente concrete din festivalul omului, scrise de AI din `stats.moments` (cardul „Festivalul
   * tău, povestit de AI”). Lipsesc dacă sub 2 trec verificarea faptelor din route (lib/ai/moments.ts checkLine).
   */
  moments: z.array(z.string().max(MAX_MOMENT_CHARS)).min(2).max(3).optional(),
});

export type WrappedAI = z.infer<typeof WrappedAI>;

// Ce trimite clientul la /api/analyze (treapta 1: doar text anonim).
export const AnalyzeRequest = z.object({
  mode: z.enum(["text", "images"]),
  stats: z.object({
    sets: z.array(z.string().max(80)).max(60),
    topArtist: z.string().max(80).nullable(),
    latestShot: z.string().max(5).nullable(),
    goldenHourCount: z.number().int().min(0),
    topMoshScore: z.number().min(0).max(100).nullable(),
    daysPresent: z.number().int().min(0).max(5),
    selfieShare: z.number().min(0).max(1).nullable(),
    groupShare: z.number().min(0).max(1).nullable(),
    suggestedPersona: z.enum(PERSONA_IDS),
    /** opțional (clienții vechi nu-l trimit): momentele concrete pentru cardul AI */
    moments: MomentsPayload.optional(),
  }),
  images: z.array(z.string()).max(24).optional(),
  // id aleator de telefon (lib/events.ts): cheia pentru rate limit, ca sala de pe un singur Wi-Fi să nu se blocheze
  // (un id ciudat nu strică cererea: e ignorat, iar limita cade pe IP)
  deviceId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequest>;
