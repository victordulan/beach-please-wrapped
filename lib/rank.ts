// Clasamentul artiștilor: UNUL singur pentru tot Wrapped-ul (juriu, 13 dec: „pe ecran primul artist era unul, în PNG
// altul”). Îl folosesc Top 5 și rezumatul de pe ecran (lib/storyExtras), quiz-ul, rezumatul și textul seturilor din
// PNG (lib/slides), stats.topArtist (lib/stats) și, prin el, textul trimis la AI (lib/ai/client).
// Decizia lui Victor: după MINUTE (același artist în mai multe zile se adună); egalitate → mai multe poze → numele (ro).
import type { SetMatch } from "@/lib/types";

export type ArtistRank = { artist: string; minutes: number; photos: number };

type RankInput = Pick<SetMatch, "artist" | "minutes" | "mediaIds">;

/** Minute desc (rotunjite după adunare: cifra de pe card), apoi poze desc, apoi numele (colațiune „ro”). */
export function rankArtists(sets: readonly RankInput[]): ArtistRank[] {
  const by = new Map<string, ArtistRank>();
  for (const x of sets) {
    const a = by.get(x.artist) ?? { artist: x.artist, minutes: 0, photos: 0 };
    a.minutes += Number.isFinite(x.minutes) ? x.minutes : 0;
    a.photos += Array.isArray(x.mediaIds) ? x.mediaIds.length : 0;
    by.set(x.artist, a);
  }
  return [...by.values()]
    .map((a) => ({ ...a, minutes: Math.round(a.minutes) }))
    .sort((a, b) => b.minutes - a.minutes || b.photos - a.photos || a.artist.localeCompare(b.artist, "ro"));
}

/** Artistul #1 din clasament, sau null fără seturi. */
export const topArtistOf = (sets: readonly RankInput[]): string | null => rankArtists(sets)[0]?.artist ?? null;
