// Cât trimite un telefon spre /stage. Pe Supabase Free, sala întreagă trebuie să rămână sub ~100 mesaje/s.
export const SEND_MS = 1000; // 1 Hz pe telefon; UI-ul local rămâne la 10 Hz
export const IDLE_MIN = 5; // sub scorul ăsta telefonul e „nemișcat”
export const HEARTBEAT_MS = 5000; // un nemișcat trimite doar semn de viață

export function shouldSend(score: number, lastSent: number | null, msSinceLast: number): boolean {
  if (lastSent === null) return true;
  if (score >= IDLE_MIN) return true;
  if (lastSent >= IDLE_MIN) return true; // a coborât: trimitem o dată, ca gauge-ul să scadă
  return msSinceLast >= HEARTBEAT_MS;
}
