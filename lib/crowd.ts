// „Toată sala în pit" (issue #7): energia sălii = media scorurilor telefoanelor live, plus recordul sălii.
// Pur: fără React, fără ceas global (primește `now`), ca să se poată testa.

/** Un telefon intră în medie doar dacă a trimis în ultimele 2,5 s (telefoanele trimit la 1 Hz). */
export const CROWD_LIVE_MS = 2500;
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
