// Vârfurile de mosh salvate pe telefon (intră în Wrapped, slide-ul 4).

import { cleanStats, type MoshSessionStats } from "@/lib/mosh/session";
import type { MoshPeak, SongGuess } from "@/lib/types";

export const MOSH_PEAKS_KEY = "bpw.moshPeaks";
const MAX_PEAKS = 50;

/** Vârful + (opțional, doar la cele noi din /mosh) statisticile sesiunii. Cititorii vechi văd un MoshPeak obișnuit. */
export type SavedMoshPeak = MoshPeak & { session?: MoshSessionStats };

type StoredPeak = Omit<SavedMoshPeak, "at"> & { at: string };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

function readSong(x: unknown): SongGuess | null | undefined {
  if (x === null || x === undefined) return null;
  if (!isObj(x) || typeof x.artist !== "string" || typeof x.title !== "string") return undefined; // invalid
  return { artist: x.artist, title: x.title, estimated: x.estimated === true };
}

/**
 * Un vârf citit din localStorage, validat câmp cu câmp (QA: un `peakG` „x” trecea și bloca /wrapped la `toFixed`).
 * Orice câmp obligatoriu invalid → null (vârful e aruncat); `score` e limitat la 0–100.
 */
function readPeak(x: unknown): SavedMoshPeak | null {
  if (!isObj(x)) return null;
  const { score, peakG, at, source, mediaId } = x;
  if (!isNum(score) || !isNum(peakG) || peakG < 0) return null;
  if (typeof at !== "string") return null;
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return null;
  if (source !== "live" && source !== "video") return null;
  const song = readSong(x.song);
  if (song === undefined) return null;
  const p: SavedMoshPeak = { score: Math.max(0, Math.min(100, score)), peakG, at: date, song, source };
  if (typeof mediaId === "string") p.mediaId = mediaId;
  const session = x.session === undefined ? null : cleanStats(x.session);
  if (session) p.session = session;
  return p;
}

export function loadMoshPeaks(): SavedMoshPeak[] {
  const s = storage();
  if (!s) return [];
  try {
    const raw: unknown = JSON.parse(s.getItem(MOSH_PEAKS_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.map(readPeak).filter((p): p is SavedMoshPeak => p !== null);
  } catch {
    return [];
  }
}

/** Recordul de pe telefonul ăsta (scorul cel mai mare salvat), sau null. */
export function bestMoshPeak(): SavedMoshPeak | null {
  return loadMoshPeaks().reduce<SavedMoshPeak | null>((b, p) => (!b || p.score > b.score ? p : b), null);
}

export function saveMoshPeak(p: SavedMoshPeak): void {
  const s = storage();
  if (!s) return;
  const all = [...loadMoshPeaks(), p].slice(-MAX_PEAKS);
  const out: StoredPeak[] = all.map((x) => ({ ...x, at: x.at.toISOString() }));
  try {
    s.setItem(MOSH_PEAKS_KEY, JSON.stringify(out));
  } catch {
    // stocare plină sau mod privat: vârful se pierde, Mosh Mode merge mai departe
  }
}
