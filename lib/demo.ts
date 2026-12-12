// Wrapped demo (date fictive din data/demo-wrapped.json), pentru preview și ca plasă de siguranță pe scenă.
import demo from "@/data/demo-wrapped.json";
import { FESTIVAL_BRAND } from "@/lib/festival";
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
