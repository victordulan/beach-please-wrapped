// Cardul „Vârsta ta muzicală” (musicage, 13 dec), ca „listening age” de la Spotify: anul mediu al muzicii din seturile
// la care ai stat, ponderat cu minutele. Anii vin din data/artist-years.json (surse publice; null = necunoscut, nu
// inventat). Per set: media anilor pieselor din setlist-ul slotului, altfel coreYear-ul artistului, altfel setul e sărit.
// Vârsta = round(2026 − Y + 16), plafonată la 14..60. Sub 3 seturi cu an: fără card.

export type YearsData = {
  artists: Record<string, { coreYear?: number | null }>;
  songs: Record<string, Record<string, number>>;
};
export type MusicAge = {
  age: number;
  /** anul mediu ponderat (zecimal) */
  year: number;
  /** eticheta epocii („Anii 2010”…) */
  era: string;
  /** seturile cu an, în ordinea primită: punctele de pe axa anilor */
  sets: { artist: string; year: number; minutes: number }[];
  oldest: { artist: string; year: number };
  newest: { artist: string; year: number };
};

export const MUSIC_AGE_NOW = 2026;
export const MUSIC_AGE_MIN_SETS = 3;
const AGE_OFFSET = 16; // muzica pe care o asculți „ca la 16 ani”
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);
const fin = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Anul unui set: media anilor pieselor din setlist, altfel coreYear-ul artistului, altfel null. */
export function setYear(slotId: string, artist: string, data: YearsData): number | null {
  const songs = data.songs && own(data.songs, slotId) ? Object.values(data.songs[slotId]).filter(fin) : [];
  if (songs.length) return songs.reduce((s, y) => s + y, 0) / songs.length;
  const core = data.artists && own(data.artists, artist) ? data.artists[artist]?.coreYear : null;
  return fin(core) ? core : null;
}

export function eraOf(year: number): string {
  if (year < 2000) return "Anii ’90";
  if (year < 2010) return "Anii 2000";
  if (year < 2015) return "Începutul anilor 2010";
  if (year < 2020) return "Finalul anilor 2010";
  if (year < 2024) return "Începutul anilor 2020";
  return "Muzica de acum";
}

export function musicAgeOf(sets: readonly { slotId: string; artist: string; minutes: number }[], data: YearsData, now = MUSIC_AGE_NOW): MusicAge | null {
  const rows: MusicAge["sets"] = [];
  for (const s of sets ?? []) {
    if (!s?.artist) continue;
    const y = setYear(s.slotId, s.artist, data);
    if (y === null) continue;
    rows.push({ artist: s.artist, year: y, minutes: fin(s.minutes) && s.minutes > 0 ? s.minutes : 0 });
  }
  if (rows.length < MUSIC_AGE_MIN_SETS) return null;
  let w = 0;
  let sum = 0;
  for (const r of rows) {
    const k = Math.max(1, r.minutes);
    w += k;
    sum += k * r.year;
  }
  const year = sum / w;
  const age = Math.min(60, Math.max(14, Math.round(now - year + AGE_OFFSET)));
  const round = (r: { artist: string; year: number }) => ({ artist: r.artist, year: Math.round(r.year) });
  const byYear = [...rows].sort((a, b) => a.year - b.year);
  const oldest = round(byYear[0]);
  // cel mai nou: alt artist decât cel mai vechi, dacă există
  const newestRow = [...byYear].reverse().find((r) => r.artist !== oldest.artist) ?? byYear[byYear.length - 1];
  return { age, year, era: eraOf(year), sets: rows, oldest, newest: round(newestRow) };
}
