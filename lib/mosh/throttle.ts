// Cât trimite un telefon spre /stage. Pe Supabase Free, sala întreagă trebuie să rămână sub ~100 mesaje/s.
export const SEND_MS = 1000; // verificăm o dată pe secundă; UI-ul local rămâne la 10 Hz
export const IDLE_MIN = 5; // sub scorul ăsta telefonul e „nemișcat”
export const MIN_DELTA = 3; // retrimitem doar dacă scorul s-a schimbat cu cel puțin atât
export const ACTIVE_HEARTBEAT_MS = 2000; // cine sare constant: /stage îl ține „live” 2,5 s după ultimul mesaj
export const HEARTBEAT_MS = 5000; // un nemișcat trimite doar semn de viață

// Tick-ul vine dintr-un setInterval de SEND_MS, care întârzie câțiva ms: fără toleranță, la 1995 ms nu trimite și
// următorul mesaj pleacă abia la ~3 s, peste LIVE_MS de pe /stage (review coordonator). Tolerăm o jumătate de tick.
const JITTER_MS = SEND_MS / 2;

/**
 * @param maxSent cel mai mare scor trimis în sesiunea asta: o creștere peste el pleacă imediat, chiar de 1 punct,
 *                ca vârful real să ajungă în clasament (lângă 100, scorul nu se mai mișcă cu ≥ 3).
 */
export function shouldSend(score: number, lastSent: number | null, msSinceLast: number, maxSent?: number | null): boolean {
  if (lastSent === null) return true;
  if (maxSent != null && score > maxSent) return true;
  if (Math.abs(score - lastSent) >= MIN_DELTA) return true;
  if (score < IDLE_MIN && lastSent >= IDLE_MIN) return true; // a coborât sub prag: o dată, ca gauge-ul să scadă
  return msSinceLast >= (score >= IDLE_MIN ? ACTIVE_HEARTBEAT_MS : HEARTBEAT_MS) - JITTER_MS;
}

/**
 * Ce scor pleacă la tick-ul de SEND_MS: vârful atins de la ultima trimitere, dacă e un maxim nou al sesiunii,
 * altfel scorul curent. Altfel un vârf de o clipă între două tick-uri nu ajungea niciodată pe /stage (e2e M2).
 */
export function scoreToSend(current: number, peakSinceSend: number | null, maxSent: number | null): number {
  if (peakSinceSend !== null && peakSinceSend > (maxSent ?? -1) && peakSinceSend > current) return peakSinceSend;
  return current;
}
