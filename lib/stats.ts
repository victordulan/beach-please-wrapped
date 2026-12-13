// Statisticile Wrapped (plan, Task 3). Funcție pură: fără fișiere, fără DOM.

import { festivalDay, inWindow, localHHMM, MAIN_STAGE_ID, minutesIntoFestivalDay, OFFSET_MS } from "@/lib/festival";
import { topArtistOf } from "@/lib/rank";
import type { CapturedMedia, MoshPeak, SetMatch, ShotLabel, WrappedStats } from "@/lib/types";

const GOLDEN_FROM = 20 * 60; // 20:00
const GOLDEN_TO = 21 * 60 + 15; // 21:15

const localMinutes = (d: Date) => {
  const l = new Date(d.getTime() + OFFSET_MS);
  return l.getUTCHours() * 60 + l.getUTCMinutes();
};

/** Ora de aur (20:00–21:15, ora locală), aceeași fereastră ca goldenHourCount. */
export const inGoldenHour = (d: Date) => {
  const lm = localMinutes(d);
  return lm >= GOLDEN_FROM && lm <= GOLDEN_TO;
};

export function buildWrappedStats(media: CapturedMedia[], matches: SetMatch[], peaks: MoshPeak[]): WrappedStats {
  const photoCount = media.filter((m) => m.kind === "photo").length;
  const videoCount = media.filter((m) => m.kind === "video").length;
  const undatedCount = media.filter((m) => !m.capturedAt).length;

  const dated = media
    .filter((m): m is CapturedMedia & { capturedAt: Date } => !!m.capturedAt && inWindow(m.capturedAt))
    .map((m) => ({ m, at: m.capturedAt, day: festivalDay(m.capturedAt) }))
    .filter((x): x is typeof x & { day: number } => x.day !== null);

  const daysPresent = [...new Set(dated.map((x) => x.day))].sort((a, b) => a - b);

  let latestShot: ShotLabel | null = null;
  let earliestShot: ShotLabel | null = null;
  let latestKey = -1;
  let earliestKey = Infinity;
  for (const x of dated) {
    const k = minutesIntoFestivalDay(x.at);
    if (k > latestKey) {
      latestKey = k;
      latestShot = { at: x.at, label: localHHMM(x.at) };
    }
    if (k < earliestKey) {
      earliestKey = k;
      earliestShot = { at: x.at, label: localHHMM(x.at) };
    }
  }

  const goldenHourCount = dated.filter((x) => {
    if (x.m.kind !== "photo") return false;
    return inGoldenHour(x.at);
  }).length;

  let longestDay: WrappedStats["longestDay"] = null;
  for (const day of daysPresent) {
    const ts = dated.filter((x) => x.day === day).map((x) => x.at.getTime());
    const hours = Math.round(((Math.max(...ts) - Math.min(...ts)) / 3_600_000) * 10) / 10;
    if (!longestDay || hours > longestDay.hours) longestDay = { day, hours };
  }

  // același clasament ca Top 5, rezumatul și PNG-urile (lib/rank): minute, apoi poze, apoi numele
  const topArtist = topArtistOf(matches);
  const mainStageMinutes = matches.filter((s) => s.stageId === MAIN_STAGE_ID).reduce((n, s) => n + s.minutes, 0);

  const topMosh = peaks.reduce<MoshPeak | null>((best, p) => (!best || p.score > best.score ? p : best), null);

  return {
    photoCount,
    videoCount,
    undatedCount,
    inWindowCount: dated.length,
    daysPresent,
    sets: matches,
    topArtist,
    mainStageMinutes,
    latestShot,
    earliestShot,
    goldenHourCount,
    longestDay,
    topMosh,
  };
}
