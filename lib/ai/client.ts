// Clientul pentru /api/analyze. La Claude pleacă doar text anonim (statistici), Art. 9.5.
import type { SignalSummary } from "@/lib/ai/personas";
import { MAX_IMAGES } from "@/lib/ai/guards";
import { momentsPayload } from "@/lib/ai/moments";
import type { AnalyzeRequest, WrappedAI } from "@/lib/ai/schema";
import type { PersonaId, WrappedStats } from "@/lib/types";
import { ledgerAI } from "@/lib/ledger";

export function toAnalyzeStats(s: WrappedStats, persona: PersonaId, sig: SignalSummary): AnalyzeRequest["stats"] {
  // în ordinea în care le-ai văzut (QA: ordinea ieșea inversă), fiecare artist o dată
  const sets = [...new Set([...s.sets].sort((a, b) => a.firstAt.getTime() - b.firstAt.getTime()).map((m) => m.artist.slice(0, 80)))].slice(0, 60);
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
    // juriu, 13 dec: momentele concrete (zi, oră, minute, scor, piesă) pentru cardul „Festivalul tău, povestit de AI”
    moments: momentsPayload(s),
  };
}

let fallbackId: string | null = null;
/**
 * Id-ul telefonului pentru rate limit; dacă localStorage e blocat, un id doar pentru sesiunea asta.
 * lib/events vine cu supabase-js (~60 KB gz): îl cerem abia aici, ca să nu intre în încărcarea lui /wrapped.
 */
async function safeDeviceId(): Promise<string> {
  try {
    const { deviceId } = await import("@/lib/events");
    return deviceId();
  } catch {
    return (fallbackId ??= Math.random().toString(36).slice(2, 10));
  }
}

// Orice răspuns care nu e 2xx cu texte valide (400/403/413/429/5xx, body HTML de la platformă, rețea) → null.
async function call(body: AnalyzeRequest): Promise<WrappedAI | null> {
  try {
    ledgerAI(body); // F11: lista locală «Ce a plecat», mascată; nu aruncă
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
  const id = await safeDeviceId();
  if (images?.length) {
    const r = await call({ mode: "images", stats, images: images.slice(0, MAX_IMAGES), deviceId: id });
    if (r) return r;
  }
  return call({ mode: "text", stats, deviceId: id });
}

export const AI_IMAGES_ENABLED = process.env.NEXT_PUBLIC_AI_IMAGES === "on";
