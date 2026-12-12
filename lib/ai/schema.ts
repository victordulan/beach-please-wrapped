import { z } from "zod";
import { PERSONA_IDS } from "@/lib/ai/personas";

const caption = z.string().max(80);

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
