// B3: scorul sesiunii de Mosh tocmai încheiate ajunge în Wrapped printr-o referință LOCALĂ, opacă (8 caractere).
// În URL nu pleacă nici scorul, nici numele, nici ora: doar referința, care are sens numai pe telefonul ăsta
// (localStorage). Un record vechi de 97 nu înlocuiește scorul de 73 obținut acum. Fără referință (bilet deschis
// separat), Wrapped-ul recitește recordul de pe telefon în clipa în care e cerut. Fără scor, nu inventăm unul.
import type { SavedMoshPeak } from "@/lib/mosh/sessions";

export const MOSH_REFS_KEY = "bpw.moshRefs";
const MAX_REFS = 10;

type Refs = Record<string, string>; // ref → ora vârfului (ISO), cheia vârfului din bpw.moshPeaks

function readRefs(s: Storage | null): Refs {
  if (!s) return {};
  try {
    const raw: unknown = JSON.parse(s.getItem(MOSH_REFS_KEY) ?? "{}");
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: Refs = {};
    for (const [k, v] of Object.entries(raw)) if (/^[a-z0-9]{8}$/.test(k) && typeof v === "string") out[k] = v;
    return out;
  } catch {
    return {};
  }
}

function randomRef(): string {
  const abc = "abcdefghijklmnopqrstuvwxyz0123456789";
  const bytes = new Uint8Array(8);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let k = 0; k < 8; k++) bytes[k] = Math.floor(Math.random() * 256);
  }
  // primul caracter e mereu literă: o cheie doar din cifre ar fi sortată de JS înaintea celorlalte și tăiată la MAX_REFS
  return Array.from(bytes, (b, k) => (k === 0 ? abc[b % 26] : abc[b % abc.length])).join("");
}

/** Referința pentru vârful salvat la `at` (ora vârfului e cheia lui în bpw.moshPeaks). Fără stocare: o referință moartă. */
export function makeMoshRef(at: Date, s: Storage | null): string {
  const ref = randomRef();
  if (!s) return ref;
  const refs = readRefs(s);
  refs[ref] = at.toISOString();
  const kept = Object.entries(refs).slice(-MAX_REFS);
  try {
    s.setItem(MOSH_REFS_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // stocare plină / mod privat: Wrapped-ul va folosi recordul
  }
  return ref;
}

export type WrappedPeak = { kind: "session" | "record"; peak: SavedMoshPeak } | { kind: null; peak: null };

/**
 * Ce scor intră în Wrapped: vârful sesiunii din referință, dacă există încă pe telefon; altfel recordul (cel mai mare
 * scor salvat, recitit acum); altfel nimic. Scorurile sub 1 nu contează.
 */
export function pickWrappedPeak(ref: string | null | undefined, peaks: SavedMoshPeak[], s: Storage | null): WrappedPeak {
  const ok = peaks.filter((p) => p.score >= 1);
  if (ref) {
    const iso = readRefs(s)[ref];
    const t = iso ? Date.parse(iso) : NaN;
    const hit = Number.isFinite(t) ? ok.find((p) => p.at.getTime() === t) : undefined;
    if (hit) return { kind: "session", peak: hit };
  }
  const best = ok.reduce<SavedMoshPeak | null>((b, p) => (!b || p.score > b.score ? p : b), null);
  return best ? { kind: "record", peak: best } : { kind: null, peak: null };
}

/** Eticheta de pe cardul mosh: scorul sesiunii sau recordul personal (sunt lucruri diferite). */
export const moshKindLabel = (kind: WrappedPeak["kind"]) => (kind === "session" ? "Scorul sesiunii" : kind === "record" ? "Recordul tău" : "");
