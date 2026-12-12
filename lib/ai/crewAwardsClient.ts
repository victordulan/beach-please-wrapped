// Clientul pentru /api/crew-awards (F14). Pleacă DOAR AwardStats (M1…Mn și cifre), Art. 9.5.
// Orice eroare → null: UI-ul are deja premiile calculate pe telefon, deci nu așteaptă niciodată după Claude.
import type { AwardStats } from "@/lib/crewAwards";
import { ledgerCrewAwards } from "@/lib/ledger";

let fallbackId: string | null = null;
/** Copie a safeDeviceId din lib/ai/client.ts (acolo e privată): id-ul telefonului pentru rate limit. */
async function safeDeviceId(): Promise<string> {
  try {
    const { deviceId } = await import("@/lib/events");
    return deviceId();
  } catch {
    return (fallbackId ??= Math.random().toString(36).slice(2, 10));
  }
}

/** Răspunsul brut ({ awards }), re-validat pe telefon cu validateAwards. null la orice eroare sau după 12 s. */
export async function fetchCrewAwards(stats: AwardStats): Promise<{ awards: unknown[] } | null> {
  try {
    const body = { stats, deviceId: await safeDeviceId() };
    ledgerCrewAwards(body); // F11: lista locală «Ce a plecat», exact body-ul de mai jos, mascat; sincron, nu aruncă
    const r = await fetch("/api/crew-awards", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
    if (!r.ok) return null;
    const j = (await r.json().catch(() => null)) as { awards?: unknown } | null;
    return j && Array.isArray(j.awards) ? { awards: j.awards } : null;
  } catch {
    return null;
  }
}
