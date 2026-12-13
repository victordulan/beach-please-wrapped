// Topul artiștilor: UN SINGUR clasament pentru cardul Top 5 (storyExtras.top5), rezumat (summary.topSets),
// descrierea accesibilă a rezumatului și PNG-ul lui. Minute totale pe artist (același artist în mai multe sloturi
// se adună, rotunjit la minut), apoi numărul de fișiere, apoi numele cu colațiunea română.
// „Cel mai pozat” e altă noțiune: `topArtist` din lib/stats.ts (poze, apoi minute), trimis la AI.
import type { SetMatch } from "@/lib/types";

export type ArtistTime = { artist: string; minutes: number; files: number };

export function rankArtistsByTime(sets: readonly Pick<SetMatch, "artist" | "minutes" | "mediaIds">[]): ArtistTime[] {
  const by = new Map<string, ArtistTime>();
  for (const x of sets) {
    const a = by.get(x.artist) ?? { artist: x.artist, minutes: 0, files: 0 };
    a.minutes += x.minutes;
    a.files += x.mediaIds.length;
    by.set(x.artist, a);
  }
  return [...by.values()]
    .map((a) => ({ ...a, minutes: Math.round(a.minutes) }))
    .sort((a, b) => b.minutes - a.minutes || b.files - a.files || a.artist.localeCompare(b.artist, "ro"));
}
