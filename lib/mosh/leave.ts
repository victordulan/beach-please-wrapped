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
  /** Vârful s-a salvat fără melodie: un now_playing primit în SONG_GRACE_MS după ieșire se mai poate atașa. */
  awaitSong: boolean;
};

/** Cât mai ascultăm după ieșire o melodie (/stage o retrimite la câteva secunde pentru telefoanele noi). */
export const SONG_GRACE_MS = 6000;

type EndSong = { artist: string; title: string; atEnd: true };

const bestSong = (s: { artist: string; title: string } | null, atEnd = false): MoshBest["song"] =>
  s ? (atEnd ? { artist: s.artist, title: s.title, atEnd: true } : { artist: s.artist, title: s.title }) : null;

/** Melodia care cânta la finalul sesiunii, sau null (nimic, „Oprește” sau titlu gol). */
const endSong = (p: NowPlaying | null | undefined): EndSong | null =>
  p && p.title ? { artist: p.artist, title: p.title, atEnd: true } : null;

/**
 * @param b vârful sesiunii (bestRef), sau null
 * @param before recordul salvat dinainte de sesiune (bestMoshPeak()), sau null
 * @param current melodia știută la ieșire (songRef; null după „Oprește”). Se folosește DOAR dacă vârful n-are melodie
 *   (D4: un jurat intrat târziu sare 3 s, iar /stage retrimite melodia abia după câteva secunde). Atunci e marcată
 *   „pe final” (atEnd / songAtEnd) și estimată: nu știm sigur că era și la vârf.
 */
export function leaveOutcome(
  b: SessionBest | null,
  stats: MoshSessionStats,
  before: SavedMoshPeak | null,
  current: NowPlaying | null = null,
): LeaveOutcome {
  const late = b && !b.song ? endSong(current) : null;
  const peak: SavedMoshPeak | null =
    b && b.score > 0
      ? {
          score: b.score,
          peakG: b.peakG,
          at: b.at,
          song: b.song
            ? { artist: b.song.artist, title: b.song.title, estimated: false }
            : late
              ? { artist: late.artist, title: late.title, estimated: true }
              : null,
          source: "live",
          session: stats,
          ...(late ? { songAtEnd: true as const } : {}),
        }
      : null;
  // Sub „Cel mai mare mosh al tău” stă recordul (de pe telefonul ăsta), nu sesiunea: o sesiune de 0 după un 95
  // nu mai arată 0. Cardul de share folosește tot recordul.
  const mine: MoshBest | null = b ? { score: b.score, peakG: b.peakG, song: late ?? bestSong(b.song) } : null;
  const record: MoshBest | null =
    before && before.score > (mine?.score ?? 0)
      ? { score: before.score, peakG: before.peakG, song: bestSong(before.song, before.songAtEnd === true) }
      : mine;
  return {
    peak,
    mine,
    record,
    score: mine?.score ?? 0,
    newRecord: !!mine && mine.score > 0 && mine.score > (before?.score ?? 0),
    awaitSong: !!peak && !peak.song,
  };
}

/**
 * Un now_playing primit după ieșire (`leftAt`), cât timp vârful salvat n-are melodie: melodia de atașat, sau null
 * (în afara ferestrei de grație, „Oprește” sau titlu gol). Primul now_playing decide: după el nu mai ascultăm.
 */
export function lateSong(p: NowPlaying | null, leftAt: number, now: number): EndSong | null {
  if (now < leftAt || now - leftAt > SONG_GRACE_MS) return null;
  return endSong(p);
}

/** Cardul / recordul cu melodia de final atașată (scorul și vârful rămân). */
export function withEndSong(b: MoshBest, song: EndSong): MoshBest {
  return { ...b, song };
}
