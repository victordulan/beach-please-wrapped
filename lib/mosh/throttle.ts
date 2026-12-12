// Cât trimite un telefon spre /stage. Pe Supabase Free, sala întreagă trebuie să rămână sub ~100 mesaje/s.
export const SEND_MS = 1000; // verificăm o dată pe secundă; UI-ul local rămâne la 10 Hz
export const IDLE_MIN = 5; // sub scorul ăsta telefonul e „nemișcat”
export const MIN_DELTA = 3; // retrimitem doar dacă scorul s-a schimbat cu cel puțin atât
export const ACTIVE_HEARTBEAT_MS = 2000; // cine sare constant: /stage îl ține „live” 2,5 s după ultimul mesaj
export const HEARTBEAT_MS = 5000; // un nemișcat trimite doar semn de viață

export function shouldSend(score: number, lastSent: number | null, msSinceLast: number): boolean {
  if (lastSent === null) return true;
  if (Math.abs(score - lastSent) >= MIN_DELTA) return true;
  if (score < IDLE_MIN && lastSent >= IDLE_MIN) return true; // a coborât sub prag: o dată, ca gauge-ul să scadă
  return msSinceLast >= (score >= IDLE_MIN ? ACTIVE_HEARTBEAT_MS : HEARTBEAT_MS);
}
