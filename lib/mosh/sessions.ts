// Vârfurile de mosh salvate pe telefon (intră în Wrapped, slide-ul 4).

import { cleanStats, type MoshSessionStats } from "@/lib/mosh/session";
import type { MoshPeak, SongGuess } from "@/lib/types";

export const MOSH_PEAKS_KEY = "bpw.moshPeaks";
const MAX_PEAKS = 50;

/**
 * Vârful + (opțional, doar la cele noi din /mosh) statisticile sesiunii. Cititorii vechi văd un MoshPeak obișnuit.
 * `songAtEnd`: melodia a ajuns după vârf (cea de la finalul sesiunii, D4), deci e și `estimated`.
 */
export type SavedMoshPeak = MoshPeak & { session?: MoshSessionStats; songAtEnd?: true };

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
  if (x.songAtEnd === true && song) p.songAtEnd = true;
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

function writePeaks(s: Storage, all: SavedMoshPeak[]): void {
  const out: StoredPeak[] = all.map((x) => ({ ...x, at: x.at.toISOString() }));
  try {
    s.setItem(MOSH_PEAKS_KEY, JSON.stringify(out));
  } catch {
    // stocare plină sau mod privat: vârful se pierde, Mosh Mode merge mai departe
  }
}

export function saveMoshPeak(p: SavedMoshPeak): void {
  const s = storage();
  if (!s) return;
  writePeaks(s, [...loadMoshPeaks(), p].slice(-MAX_PEAKS));
}

/**
 * D4: melodia ajunsă imediat după ieșirea din pit se pune pe vârful live salvat (identificat după `at`) care n-are
 * melodie; marcată `estimated` și `songAtEnd`. O melodie deja știută nu se suprascrie. true = s-a atașat.
 */
export function attachMoshSong(at: Date, song: { artist: string; title: string }): boolean {
  const s = storage();
  if (!s || !song.title) return false;
  const all = loadMoshPeaks();
  const t = at.getTime();
  const i = all.findLastIndex((p) => p.source === "live" && p.at.getTime() === t);
  if (i < 0 || all[i].song) return false;
  all[i] = { ...all[i], song: { artist: song.artist, title: song.title, estimated: true }, songAtEnd: true };
  writePeaks(s, all);
  return true;
}
