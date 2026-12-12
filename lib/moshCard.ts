// Card de share după Mosh Mode (issue #8): un singur slide, desenat cu drawSlide/buildStoryFiles din lib/share.ts
// (care pun deja link-ul aplicației și QR-ul în footer). Pur, fără nume de festival scrise aici (vin din opts / data/).
import type { SlideData } from "@/lib/types";

/** `atEnd`: melodia nu era știută la vârf, e cea care cânta la finalul sesiunii (D4). */
export type MoshBest = { score: number; peakG: number; song: { artist: string; title: string; atEnd?: boolean } | null };

export type MoshCardOptions = {
  festivalName: string;
  nextEdition: string;
  /**
   * Doar date reale din sală (ex. clasamentul de pe /stage): câte telefoane au avut scor mai mare și câte au fost în total.
   * Fără ele, cardul nu are rang: nu inventăm cifre.
   */
  room?: { above: number; total: number } | null;
};

const MIN_ROOM = 10; // sub atâtea telefoane, „Top X%” nu înseamnă nimic

export function moshCardSlide(best: MoshBest, opts: MoshCardOptions): SlideData {
  const g = best.peakG.toFixed(1).replace(".", ",");
  const song = best.song?.title
    ? `${best.song.atEnd ? "Pe final cânta" : "La"} „${best.song.title}”${best.song.artist ? ` – ${best.song.artist}` : ""}`
    : null;
  const r = opts.room;
  const top = r && r.total >= MIN_ROOM ? Math.max(1, Math.ceil(((r.above + 1) / r.total) * 100)) : null;
  return {
    key: "mosh",
    title: "Cel mai mare mosh al meu",
    big: String(Math.round(best.score)),
    sub: song ?? `vârf ${g} g`,
    badge: top !== null ? `Top ${top}% din sală` : undefined,
  };
}
