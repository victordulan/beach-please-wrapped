// Ieșirea din pit (/mosh, leavePit): ce se salvează, ce record arată ecranul de final și cardul de share. Pur.

import type { MoshBest } from "@/lib/moshCard";
import type { MoshSessionStats } from "@/lib/mosh/session";
import type { SavedMoshPeak } from "@/lib/mosh/sessions";
import type { NowPlaying } from "@/lib/types";

/** Vârful sesiunii, ținut în bestRef: melodia e cea cunoscută în clipa vârfului (sau null). */
export type SessionBest = { score: number; peakG: number; at: Date; song: NowPlaying | null };

export type LeaveOutcome = {
  /** Ce se salvează pe telefon (null = sesiune de 0, nu se salvează nimic). */
  peak: SavedMoshPeak | null;
  /** Vârful sesiunii, în forma cardului. */
  mine: MoshBest | null;
  /** Recordul de pe telefon (sesiunea asta sau unul mai vechi), afișat sub „Cel mai mare mosh al tău”. */
  record: MoshBest | null;
  score: number;
  newRecord: boolean;
};

const bestSong = (s: { artist: string; title: string } | null): MoshBest["song"] =>
  s ? { artist: s.artist, title: s.title } : null;

/**
 * @param b vârful sesiunii (bestRef), sau null
 * @param before recordul salvat dinainte de sesiune (bestMoshPeak()), sau null
 */
export function leaveOutcome(b: SessionBest | null, stats: MoshSessionStats, before: SavedMoshPeak | null): LeaveOutcome {
  const peak: SavedMoshPeak | null =
    b && b.score > 0
      ? {
          score: b.score,
          peakG: b.peakG,
          at: b.at,
          song: b.song ? { artist: b.song.artist, title: b.song.title, estimated: false } : null,
          source: "live",
          session: stats,
        }
      : null;
  // Sub „Cel mai mare mosh al tău” stă recordul (de pe telefonul ăsta), nu sesiunea: o sesiune de 0 după un 95
  // nu mai arată 0. Cardul de share folosește tot recordul.
  const mine: MoshBest | null = b ? { score: b.score, peakG: b.peakG, song: bestSong(b.song) } : null;
  const record: MoshBest | null =
    before && before.score > (mine?.score ?? 0)
      ? { score: before.score, peakG: before.peakG, song: bestSong(before.song) }
      : mine;
  return {
    peak,
    mine,
    record,
    score: mine?.score ?? 0,
    newRecord: !!mine && mine.score > 0 && mine.score > (before?.score ?? 0),
  };
}
