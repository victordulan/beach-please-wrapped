// Statisticile unei sesiuni în pit (Mosh Mode): minute măsurate, cel mai lung mosh, valuri, vârf și pauzele
// în care NU am măsurat (ecran blocat, pagină ascunsă sau înghețată). Pur: primește timpi în ms (Date.now()).
//
// O pagină web nu rulează în fundal: la ecran blocat iOS/Android opresc JS-ul și senzorul. Nu ascundem asta:
// pauzele se văd pe cardul de final („Ai blocat ecranul: n-am măsurat între 23:10 și 23:24.”).

export const MOSH_MIN = 50; // scor ≥ 50 = „mosh” (cel mai lung mosh = serie continuă peste prag)
export const WAVE_UP = 70; // un val = urcare peste 70…
export const WAVE_RESET = 60; // …și se termină când scorul scade sub 60 (histerezis: tremurul în jurul lui 70 nu numără)
export const GAP_MS = 3000; // peste atât fără eșantioane sau fără tick-uri = n-am măsurat
export const MAX_GAPS = 5; // câte pauze păstrăm (ultimele)

export type MoshGap = { from: number; to: number };

/** Ce se salvează lângă vârf (lib/mosh/sessions.ts) și ce arată cardul de final. */
export type MoshSessionStats = {
  measuredMs: number;
  longestMoshMs: number;
  waves: number;
  peak: number;
  gaps: MoshGap[];
  gapCount: number;
};

export type MoshSession = MoshSessionStats & {
  startedAt: number;
  lastAt: number | null; // ultimul tick măsurat
  runStart: number | null; // începutul seriei curente cu scor ≥ MOSH_MIN
  inWave: boolean;
  gapFrom: number | null; // pauză deschisă (pagină ascunsă / senzor tăcut)
};

export function startSession(at: number): MoshSession {
  return {
    startedAt: at,
    lastAt: null,
    runStart: null,
    inWave: false,
    gapFrom: null,
    measuredMs: 0,
    longestMoshMs: 0,
    waves: 0,
    peak: 0,
    gaps: [],
    gapCount: 0,
  };
}

function addGap(s: MoshSession, from: number, to: number): MoshSession {
  if (to - from <= GAP_MS) return s; // o notificare trasă în jos nu e „n-am măsurat”
  return { ...s, gaps: [...s.gaps, { from, to }].slice(-MAX_GAPS), gapCount: s.gapCount + 1 };
}

/**
 * Un tick al buclei de scor (10 Hz).
 * @param sampleAt momentul ultimului eveniment `devicemotion` (null = senzorul n-a trimis încă nimic)
 */
export function tickSession(s: MoshSession, at: number, score: number, sampleAt: number | null): MoshSession {
  if (sampleAt === null) return s;
  const fresh = at - sampleAt <= GAP_MS && (s.gapFrom === null || sampleAt > s.gapFrom);
  if (!fresh) {
    // senzorul tace (tab ascuns cu tick-uri încă vii): pauza pornește la ultimul eșantion
    if (s.gapFrom !== null || s.lastAt === null) return s;
    return { ...s, gapFrom: sampleAt, runStart: null, inWave: false };
  }
  let next: MoshSession = { ...s };
  let dt = s.lastAt === null ? 0 : at - s.lastAt;
  if (s.gapFrom !== null || dt > GAP_MS) {
    // revenire: după pagină ascunsă, senzor tăcut sau pagină înghețată (niciun tick > 3 s)
    next = addGap(next, s.gapFrom ?? (s.lastAt as number), at);
    next.gapFrom = null;
    next.runStart = null;
    next.inWave = false;
    dt = 0;
  }
  next.measuredMs += dt;
  next.lastAt = at;
  next.peak = Math.max(next.peak, score);
  if (score >= MOSH_MIN) {
    next.runStart ??= at;
    next.longestMoshMs = Math.max(next.longestMoshMs, at - next.runStart);
  } else {
    next.runStart = null;
  }
  if (!next.inWave && score > WAVE_UP) {
    next.waves += 1;
    next.inWave = true;
  } else if (next.inWave && score < WAVE_RESET) {
    next.inWave = false;
  }
  return next;
}

/** `visibilitychange` → hidden: pauza pornește exact acum. */
export function hideSession(s: MoshSession, at: number): MoshSession {
  if (s.gapFrom !== null || s.lastAt === null) return s;
  return { ...s, gapFrom: at, runStart: null, inWave: false };
}

/** Ieșire din pit: închide o pauză rămasă deschisă (senzorul n-a mai revenit). */
export function endSession(s: MoshSession, at: number): MoshSession {
  const from = s.gapFrom ?? (s.lastAt !== null && at - s.lastAt > GAP_MS ? s.lastAt : null);
  if (from === null) return s;
  return { ...addGap(s, from, at), gapFrom: null };
}

export function sessionStats(s: MoshSession): MoshSessionStats {
  const { measuredMs, longestMoshMs, waves, peak, gaps, gapCount } = s;
  return { measuredMs, longestMoshMs, waves, peak, gaps, gapCount };
}

// ——— texte (română) ———

/** 1 val, 2 valuri, 20 de valuri, 101 valuri, 120 de valuri. */
function count(n: number, one: string, many: string): string {
  if (n === 1) return `1 ${one}`;
  const de = n !== 0 && (n % 100 === 0 || n % 100 >= 20);
  return `${n} ${de ? "de " : ""}${many}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** „X min în pit · cel mai lung mosh Y s · Z valuri” (fără partea din mijloc dacă n-a fost mosh ≥ 50). */
export function statsLine(st: MoshSessionStats): string {
  const min = Math.round(st.measuredMs / 60_000);
  const longest = Math.round(st.longestMoshMs / 1000);
  return [
    min < 1 ? "sub 1 min în pit" : `${min} min în pit`,
    longest > 0 ? `cel mai lung mosh ${longest} s` : null,
    count(st.waves, "val", "valuri"),
  ]
    .filter(Boolean)
    .join(" · ");
}

function gapText(g: MoshGap): string {
  const a = hhmm(g.from);
  const b = hhmm(g.to);
  return a === b ? `n-am măsurat ${Math.round((g.to - g.from) / 1000)} s, la ${a}` : `n-am măsurat între ${a} și ${b}`;
}

/** Rândul onest despre pauze, sau null dacă n-au fost. */
export function gapLine(st: MoshSessionStats): string | null {
  const last = st.gaps.at(-1);
  if (!last) return null;
  const n = Math.max(st.gapCount, st.gaps.length);
  if (n === 1) return `Ai blocat ecranul: ${gapText(last)}.`;
  const t = gapText(last);
  return `Ai blocat ecranul de ${count(n, "dată", "ori")}. Ultima dată ${t}.`;
}

/** Timpul trecut în pit: m:ss sau h:mm:ss. */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

// ——— vibrația din buzunar ———

export const BUZZ_MIN = 40; // sub atât nu e un „record”
export const BUZZ_STEP = 5; // după o vibrație, doar cu cel puțin atâtea puncte mai mult…
export const BUZZ_COOLDOWN_MS = 3000; // …și după cel puțin atât (nu bâzâie cât urcă scorul)

/**
 * Vibrăm în buzunar la un record personal nou: peste recordul salvat dinainte (`record`) și peste ultima vibrație.
 * @param last ultima vibrație din sesiunea asta, sau null
 */
export function shouldBuzz(peak: number, at: number, record: number, last: { peak: number; at: number } | null): boolean {
  if (peak < BUZZ_MIN || peak <= record) return false;
  if (last && (peak < last.peak + BUZZ_STEP || at - last.at < BUZZ_COOLDOWN_MS)) return false;
  return true;
}

// ——— citire din localStorage ———

const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const nonNeg = (x: unknown): x is number => isNum(x) && x >= 0;

/** Statisticile salvate lângă un vârf, validate; null dacă sunt stricate (vârful rămâne). */
export function cleanStats(x: unknown): MoshSessionStats | null {
  if (typeof x !== "object" || x === null) return null;
  const o = x as Record<string, unknown>;
  if (!nonNeg(o.measuredMs) || !nonNeg(o.longestMoshMs) || !nonNeg(o.waves) || !nonNeg(o.peak)) return null;
  if (!Array.isArray(o.gaps)) return null;
  const gaps = o.gaps.filter(
    (g): g is MoshGap => typeof g === "object" && g !== null && isNum((g as MoshGap).from) && isNum((g as MoshGap).to),
  ).map(({ from, to }) => ({ from, to }));
  return {
    measuredMs: o.measuredMs,
    longestMoshMs: o.longestMoshMs,
    waves: o.waves,
    peak: o.peak,
    gaps,
    gapCount: nonNeg(o.gapCount) ? o.gapCount : gaps.length,
  };
}
