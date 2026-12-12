// Clientul pentru /api/analyze. La Claude pleacă doar text anonim (statistici), Art. 9.5.
import type { SignalSummary } from "@/lib/ai/personas";
import type { AnalyzeRequest, WrappedAI } from "@/lib/ai/schema";
import { deviceId } from "@/lib/events";
import type { PersonaId, WrappedStats } from "@/lib/types";

export function toAnalyzeStats(s: WrappedStats, persona: PersonaId, sig: SignalSummary): AnalyzeRequest["stats"] {
  const minutes = new Map<string, number>();
  for (const m of s.sets) minutes.set(m.artist, (minutes.get(m.artist) ?? 0) + m.minutes);
  const sets = [...minutes.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([a]) => a.slice(0, 80))
    .slice(0, 60);
  return {
    sets,
    topArtist: s.topArtist?.slice(0, 80) ?? null,
    latestShot: s.latestShot?.label.slice(0, 5) ?? null,
    goldenHourCount: Math.max(0, Math.round(s.goldenHourCount)),
    topMoshScore: s.topMosh ? Math.min(100, Math.max(0, Math.round(s.topMosh.score))) : null,
    daysPresent: Math.min(5, s.daysPresent.length),
    selfieShare: sig.facesAvailable ? sig.selfieShare : null,
    groupShare: sig.facesAvailable ? sig.groupShare : null,
    suggestedPersona: persona,
  };
}

let fallbackId: string | null = null;
/** Id-ul telefonului pentru rate limit; dacă localStorage e blocat, un id doar pentru sesiunea asta. */
function safeDeviceId(): string {
  try {
    return deviceId();
  } catch {
    return (fallbackId ??= Math.random().toString(36).slice(2, 10));
  }
}

// Orice răspuns care nu e 2xx cu texte valide (400/403/413/429/5xx, body HTML de la platformă, rețea) → null.
async function call(body: AnalyzeRequest): Promise<WrappedAI | null> {
  try {
    const r = await fetch("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(20000),
    });
    const j = (await r.json().catch(() => ({}))) as WrappedAI & { error?: string };
    return !r.ok || j.error || !j.persona ? null : j;
  } catch {
    return null;
  }
}

/**
 * null la orice eroare sau după 20 s: Wrapped-ul merge mai departe cu textele locale.
 * `images` (treapta 2) doar cu acordul omului: max 24, micșorate, cu fețele blurate. Dacă serverul
 * le refuză, cădem pe treapta 1 (doar text).
 */
export async function fetchWrappedAI(stats: AnalyzeRequest["stats"], images?: string[]): Promise<WrappedAI | null> {
  const id = safeDeviceId();
  if (images?.length) {
    const r = await call({ mode: "images", stats, images: images.slice(0, 24), deviceId: id });
    if (r) return r;
  }
  return call({ mode: "text", stats, deviceId: id });
}

export const AI_IMAGES_ENABLED = process.env.NEXT_PUBLIC_AI_IMAGES === "on";
