// „Toată sala în pit" (issue #7): energia sălii = media scorurilor telefoanelor live, plus recordul sălii.
// Pur: fără React, fără ceas global (primește `now`), ca să se poată testa.

/** Un telefon intră în medie doar dacă a trimis în ultimele 3,5 s (heartbeat ~2 s + jitter de timer și rețea, #16). */
export const CROWD_LIVE_MS = 3500;
/** Peste această medie: flash pe tot ecranul + „SALA FACE MOSH!". */
export const HYPE_AT = 70;

export type CrowdSample = { score: number; receivedAt: number };
export type CrowdStats = { live: number; avg: number; max: number };

export function crowdStats(samples: Iterable<CrowdSample>, now: number, liveMs = CROWD_LIVE_MS): CrowdStats {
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
