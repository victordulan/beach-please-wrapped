// Ce melodie cânta la ora X (plan, Task 6). Estimare din setlist: piese de ~3,5 minute.
// Live, /stage trimite melodia exactă (NowPlaying); asta e rezerva când nu există operator.

import { SETLISTS, slotsAt, TOLERANCE_MIN } from "@/lib/timetable";
import type { SetSlot, SongGuess } from "@/lib/types";

export const AVG_SONG_SEC = 210;

export function songAt(slot: SetSlot, setlist: string[] | undefined, at: Date, avgSongSec = AVG_SONG_SEC): SongGuess | null {
  const t = at.getTime();
  const start = new Date(slot.start).getTime();
  const end = new Date(slot.end).getTime();
  const tol = TOLERANCE_MIN * 60_000;
  if (t < start - tol || t > end + tol) return null;
  if (!setlist || setlist.length === 0) return { artist: slot.artist, title: "", estimated: true };
  const idx = Math.floor((t - start) / 1000 / avgSongSec);
  const i = Math.max(0, Math.min(setlist.length - 1, idx));
  return { artist: slot.artist, title: setlist[i], estimated: true };
}

/** Melodia estimată pe scena cu prioritatea cea mai mare care cânta la ora `at`. */
export function guessSongAt(at: Date): SongGuess | null {
  const slot = slotsAt(at)[0];
  return slot ? songAt(slot, SETLISTS[slot.id], at) : null;
}
