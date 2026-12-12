// F12: ce primește /api/mc și ce întoarce. Doar cifre, tipuri și venue: fără text liber (Art. 9.5).
import { z } from "zod";
import { AI_KINDS, MOODS } from "@/lib/stageMC";

export const MAX_MC_BODY = 4096;

const n100 = z.number().int().min(0).max(100);

// Cheile necunoscute (un nickname, un titlu) sunt aruncate de zod, deci nu ajung niciodată în prompt.
export const MCRequest = z.object({
  venue: z.enum(["stage", "battle"]),
  snapshot: z.object({
    online: z.number().int().min(0).max(10_000),
    avg: n100,
    max: n100,
    record: n100,
    trend: z.number().int().min(-100).max(100),
    leaderScore: n100.nullable(),
    hasSong: z.boolean(),
    crews: z.number().int().min(0).max(100),
    gap: n100.nullable(),
  }),
  kinds: z.array(z.enum(AI_KINDS)).min(1).max(5),
  round: z.number().int().min(0).max(100_000),
});
export type MCRequest = z.infer<typeof MCRequest>;

export const MCLine = z.object({ kind: z.enum(AI_KINDS), tpl: z.string().max(120), mood: z.enum(MOODS) });
export const MCResponse = z.object({ lines: z.array(MCLine).max(10), dropped: z.number().int().min(0).max(100).optional() });
export type MCResponse = z.infer<typeof MCResponse>;
