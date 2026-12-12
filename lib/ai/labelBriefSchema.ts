// F4 /label: ce primește /api/label-brief și ce întoarce. Doar cifre: piesele sunt #1…#n, în ordinea în care
// s-au cântat. Titlurile, artiștii și orice poreclă rămân pe laptop; lib/labelBrief.ts le pune înapoi (Art. 9.5).
import { z } from "zod";

export const MAX_BRIEF_SONGS = 30;
/** 30 de piese × ~80 de octeți: 8 KB ajung cu mult. */
export const MAX_BRIEF_BODY = 8 * 1024;
export const BRIEF_TEXT_MAX = 160;

export const BriefSong = z.strictObject({
  idx: z.number().int().min(1).max(MAX_BRIEF_SONGS),
  phones: z.number().int().min(1).max(100_000),
  avg: z.number().min(0).max(100),
  peak: z.number().int().min(0).max(100),
  seconds: z.number().int().min(0).max(3600),
});
export type BriefSong = z.infer<typeof BriefSong>;

// strict: o cheie în plus (titlu, artist, poreclă, deviceId) face cererea invalidă, nu e aruncată în tăcere.
export const LabelBriefRequest = z
  .strictObject({ songs: z.array(BriefSong).min(1).max(MAX_BRIEF_SONGS) })
  .refine((v) => v.songs.every((s, i) => s.idx === i + 1), { message: "piesele sunt #1…#n, în ordine" });
export type LabelBriefRequest = z.infer<typeof LabelBriefRequest>;

export type LabelBrief = {
  bestSongIdx: number;
  insights: string[];
  setlistMove: string;
  sponsorMomentIdx: number;
};

// Schema trimisă modelului: fără limite (structured outputs nu le acceptă pe toate); le aplică cleanBrief.
export const LabelBriefLoose = z.object({
  bestSongIdx: z.number().int(),
  insights: z.array(z.string()),
  setlistMove: z.string(),
  sponsorMomentIdx: z.number().int(),
});

// Ce n-are cum să reiasă din cifrele noastre (streamuri, vânzări, clasamente) și ce nu promovăm (publicul include
// minori): un astfel de raport nu ajunge pe proiector, cade pe varianta fără AI.
// „vând/vânz” doar la început de cuvânt: altfel „având” (foarte des în română) arunca rapoarte bune.
const FORBIDDEN =
  /spotify|stream|tiktok|youtube|chart|\bv[âa]n[dz]|ascult[ăa]r|alcool|alcohol|\bber[ei]\b|drog|[țţt]igar|tutun|\bvape|vodka|whisk|\bfum[aă]/i;
const REF = /#(\d+)/g;

/** Taie la n caractere (puncte de cod, fără emoji rupte), cu „…”. */
function cut(s: string, n: number): string {
  const a = Array.from(s);
  return a.length <= n ? s : a.slice(0, n - 1).join("").trimEnd() + "…";
}
const tidy = (s: string) => cut(s.replace(/\s+/g, " ").trim(), BRIEF_TEXT_MAX);

/**
 * Raportul, doar dacă e folosibil pe proiector: indici întregi în 1…n, cel puțin 3 observații și o mutare,
 * fiecare text ≤ 160, nicio trimitere #k în afara setului și nicio afirmație pe care datele nu o pot susține.
 * Altfel null (clientul pune atunci varianta fără AI).
 */
export function cleanBrief(raw: unknown, n: number): LabelBrief | null {
  if (!Number.isInteger(n) || n < 1) return null;
  const p = LabelBriefLoose.safeParse(raw);
  if (!p.success) return null;
  const inSet = (i: number) => Number.isInteger(i) && i >= 1 && i <= n;
  const { bestSongIdx, sponsorMomentIdx } = p.data;
  if (!inSet(bestSongIdx) || !inSet(sponsorMomentIdx)) return null;
  const insights = p.data.insights.map(tidy).filter(Boolean).slice(0, 3);
  const setlistMove = tidy(p.data.setlistMove);
  if (insights.length < 3 || !setlistMove) return null;
  for (const t of [...insights, setlistMove]) {
    if (FORBIDDEN.test(t)) return null;
    for (const m of t.matchAll(REF)) if (!inSet(Number(m[1]))) return null;
  }
  return { bestSongIdx, insights, setlistMove, sponsorMomentIdx };
}
