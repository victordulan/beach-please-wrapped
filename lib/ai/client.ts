// Clientul pentru /api/analyze. La Claude pleacă doar text anonim (statistici), Art. 9.5.
import type { SignalSummary } from "@/lib/ai/personas";
import type { AnalyzeRequest, WrappedAI } from "@/lib/ai/schema";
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

/** null la orice eroare sau după 20 s: Wrapped-ul merge mai departe cu textele locale. */
export async function fetchWrappedAI(stats: AnalyzeRequest["stats"]): Promise<WrappedAI | null> {
  try {
    const r = await fetch("/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ mode: "text", stats }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return null;
    const j = (await r.json()) as WrappedAI & { error?: string };
    return j.error || !j.persona ? null : j;
  } catch {
    return null;
  }
}
