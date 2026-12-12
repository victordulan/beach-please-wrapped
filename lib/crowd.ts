// „Toată sala în pit" (issue #7): energia sălii = media scorurilor telefoanelor live, plus recordul sălii.
// Pur: fără React, fără ceas global (primește `now`), ca să se poată testa.

/** Gauge-ul (maximul live): doar telefoanele auzite în ultimele 3,5 s (cine sare trimite la ~2 s + jitter, #16). */
export const CROWD_LIVE_MS = 3500;
/**
 * Sala (număr + medie) și „în pit acum”: ultimele 7 s, pentru că un telefon nemișcat trimite doar heartbeat la 5 s.
 * Pe 3,5 s, telefonul nemișcat apărea și dispărea, iar media sărea peste pragul de rearmare al flash-ului (#23).
 */
export const CROWD_ONLINE_MS = 7000;
/** Peste această medie: flash pe tot ecranul + „SALA FACE MOSH!". */
export const HYPE_AT = 70;

export type CrowdSample = { score: number; receivedAt: number };
export type CrowdStats = { live: number; avg: number; max: number };

export function crowdStats(samples: Iterable<CrowdSample>, now: number, liveMs = CROWD_ONLINE_MS): CrowdStats {
  let sum = 0;
  let live = 0;
  let max = 0;
  for (const s of samples) {
    if (now - s.receivedAt > liveMs) continue;
    sum += s.score;
    live++;
    if (s.score > max) max = s.score;
  }
  return { live, avg: live ? Math.round(sum / live) : 0, max };
}

export const nextRecord = (record: number, avg: number) => Math.max(record, avg);

/** true doar în momentul în care media trece de prag (nu cât timp stă peste). */
export const crossedUp = (prevAvg: number, avg: number, at = HYPE_AT) => prevAvg < at && avg >= at;

/** Histerezis (#16): flash-ul se rearmează doar după ce media coboară sub 50... */
export const HYPE_REARM_BELOW = 50;
/** ...și între două flash-uri trec minimum 8 s. */
export const HYPE_COOLDOWN_MS = 8000;

export type HypeState = { armed: boolean; lastAt: number };
export const INITIAL_HYPE: HypeState = { armed: true, lastAt: -Infinity };

/** Un pas: `fire` = pornește acum flash-ul „SALA FACE MOSH!". */
export function hypeStep(state: HypeState, avg: number, now: number): { state: HypeState; fire: boolean } {
  if (state.armed && avg >= HYPE_AT && now - state.lastAt >= HYPE_COOLDOWN_MS) {
    return { state: { armed: false, lastAt: now }, fire: true };
  }
  if (!state.armed && avg < HYPE_REARM_BELOW) return { state: { ...state, armed: true }, fire: false };
  return { state, fire: false };
}

/** Mod vitrină (#20): după 20 s fără niciun telefon online, /stage arată QR-ul mare + topul zilei. */
export const SHOWCASE_AFTER_MS = 20_000;

/**
 * quietSince = de când nu e niciun telefon online; manual = tasta V (null = automat);
 * hadPhones = la pasul anterior era cel puțin un telefon; at = ultimul moment văzut.
 */
export type ShowcaseState = { quietSince: number | null; manual: boolean | null; hadPhones: boolean; at: number };
export const INITIAL_SHOWCASE: ShowcaseState = { quietSince: null, manual: null, hadPhones: false, at: 0 };

export function showcaseStep(s: ShowcaseState, online: number, now: number): ShowcaseState {
  if (online > 0) {
    // primul telefon care intră după liniște: înapoi la normal, chiar dacă vitrina era pornită cu V
    const manual = s.hadPhones ? s.manual : null;
    return { quietSince: null, manual, hadPhones: true, at: now };
  }
  return { ...s, quietSince: s.quietSince ?? now, hadPhones: false, at: now };
}

export const showcaseOn = (s: ShowcaseState): boolean =>
  s.manual ?? (s.quietSince !== null && s.at - s.quietSince >= SHOWCASE_AFTER_MS);

/** Tasta V: inversează ce se vede acum. Oprită manual, vitrina revine singură doar după alte 20 s de liniște. */
export function toggleShowcase(s: ShowcaseState, now: number): ShowcaseState {
  const cur = { ...s, at: now };
  if (showcaseOn(cur)) return { ...cur, manual: null, quietSince: s.hadPhones ? null : now };
  return { ...cur, manual: true };
}
