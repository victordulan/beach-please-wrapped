// Schema cererii la /api/crew-awards (F14). Strictă: orice câmp în plus (ex. o poreclă scăpată) → 400.
// Doar M-id-uri, numere, ore HH:MM și id-uri de persona: fără text liber spre Claude (Art. 9.5, fără injecție).
import { z } from "zod";
import { PERSONA_IDS } from "@/lib/ai/personas";
import { AWARD_STAT_KEYS } from "@/lib/crewAwards";

const MID = /^M([1-9]|[12]\d|30)$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const int = (min: number, max: number) => z.number().int().min(min).max(max);

export const AwardMemberSchema = z.strictObject({
  id: z.string().regex(MID),
  sets: int(0, 200),
  minutes: int(0, 120_000),
  days: int(0, 5),
  latestShot: z.string().regex(HHMM).nullable(),
  topMosh: int(0, 100).nullable(),
  persona: z.enum(PERSONA_IDS).nullable(),
  lateSets: int(0, 200),
  crewSet: int(0, 600).nullable(),
  companion: z.strictObject({ id: z.string().regex(MID), minutes: int(1, 120_000), sets: int(1, 200) }).nullable(),
});

export const AwardStatsSchema = z
  .strictObject({
    crewSize: int(2, 30),
    distinctSets: int(0, 400),
    crewSet: z.strictObject({ count: int(2, 30), of: int(2, 30) }).nullable(),
    members: z.array(AwardMemberSchema).min(2).max(30),
  })
  .superRefine((s, ctx) => {
    const bad = (message: string) => ctx.addIssue({ code: "custom", message });
    if (s.crewSize !== s.members.length) bad("crewSize");
    if (s.crewSet && (s.crewSet.count > s.crewSet.of || s.crewSet.of !== s.crewSize)) bad("crewSet");
    const ids = new Set<string>();
    s.members.forEach((m, i) => {
      if (m.id !== `M${i + 1}`) bad("ids");
      ids.add(m.id);
    });
    for (const m of s.members) if (m.companion && (m.companion.id === m.id || !ids.has(m.companion.id))) bad("companion");
  });

export const CrewAwardsRequest = z.strictObject({
  stats: AwardStatsSchema,
  // id aleator de telefon (lib/events.ts), doar pentru rate limit; un id ciudat e ignorat
  deviceId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .optional()
    .catch(undefined),
});
export type CrewAwardsRequest = z.infer<typeof CrewAwardsRequest>;

/** Schema trimisă modelului: fără limite de lungime (le taie validateAwards). member = doar id-urile trimise. */
export function crewAwardsOutput(ids: [string, ...string[]]) {
  return z.object({
    awards: z.array(z.object({ title: z.string(), member: z.enum(ids), statKey: z.enum(AWARD_STAT_KEYS), reason: z.string() })),
  });
}
