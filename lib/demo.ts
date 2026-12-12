// Wrapped demo (date fictive din data/demo-wrapped.json), pentru preview și ca plasă de siguranță pe scenă.
import demo from "@/data/demo-wrapped.json";
import type { MoshPeak, SetMatch, WrappedStats } from "@/lib/types";

type Raw = typeof demo.stats;

function revive(raw: Raw): WrappedStats {
  const baseSet = raw.sets[0];
  // seturile demo sunt eșalonate (17:30, 18:15, …) ca story-ul să arate orele reale
  const t0 = new Date("2026-07-10T17:30:00+03:00").getTime();
  const sets: SetMatch[] = Array.from({ length: 14 }, (_, k) => ({
    ...baseSet,
    slotId: `${baseSet.slotId}${k}`,
    firstAt: new Date(t0 + k * 45 * 60_000),
    lastAt: new Date(t0 + k * 45 * 60_000 + baseSet.minutes * 60_000),
  }));
  const shot = (s: { at: string; label: string }) => ({ at: new Date(s.at), label: s.label });
  const topMosh: MoshPeak = { ...raw.topMosh, at: new Date(raw.topMosh.at), source: "live" };
  return {
    ...raw,
    sets,
    latestShot: shot(raw.latestShot),
    earliestShot: shot(raw.earliestShot),
    topMosh,
  };
}

export const DEMO = {
  festivalName: demo.festivalName,
  nextEdition: demo.nextEdition,
  presaleUrl: demo.presaleUrl,
  badges: demo.badges,
  stats: revive(demo.stats),
};
