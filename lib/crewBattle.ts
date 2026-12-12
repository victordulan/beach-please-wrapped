// Bătălia de crew pe /stage: crew-urile se întrec în Mosh Mode, live.
// Energia unui crew = media celor mai buni min(3, n) scoruri live (n = câți sunt live acum). Cu 1–2 oameni în pit
// numărul de pe proiector seamănă cu ce arată telefoanele lor (e2e M6: un jurat la 69 → 69, nu 23).
// La egalitate câștigă crew-ul cu mai mulți oameni live.
// Pur: fără React, fără ceas global (primește `now`), ca să se poată testa.
import { cleanNickname } from "@/lib/nickname";
import type { CrewTag } from "@/lib/types";

export type { CrewTag };

/** Ca la gauge-ul sălii: un telefon e live dacă a trimis în ultimele 3,5 s (heartbeat ~2 s + jitter). */
export const BATTLE_LIVE_MS = 3500;
/** Câți oameni intră în energia unui crew. */
export const BATTLE_TOP_N = 3;

export type BattleSample = { deviceId: string; score: number; receivedAt: number; crew?: CrewTag | null };
export type CrewStanding = { code: string; name: string; live: number; energy: number; top: number };

/** Validează eticheta de crew venită de pe un telefon: cod 4–8 [A-Z0-9], nume prin filtrul de porecle. */
export function cleanCrewTag(raw: unknown): CrewTag | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { code?: unknown; name?: unknown };
  if (typeof r.code !== "string") return null;
  const code = r.code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
  if (code.length < 4) return null;
  const n = cleanNickname(typeof r.name === "string" ? r.name : "", 20);
  // codul nu apare niciodată pe proiector: pe broadcast e oricum un id de grup, nu codul crew-ului (review).
  // Două crew-uri fără nume se deosebesc pe /battle prin primele 3 caractere din id-ul de grup (hash, deja public).
  return { code, name: n === "Anonim" ? `Crew fără nume · ${code.slice(0, 3).toLowerCase()}` : n };
}

export function crewStandings(
  samples: Iterable<BattleSample>,
  now: number,
  { liveMs = BATTLE_LIVE_MS, topN = BATTLE_TOP_N }: { liveMs?: number; topN?: number } = {},
): CrewStanding[] {
  const by = new Map<string, { name: string; at: number; scores: number[] }>();
  for (const s of samples) {
    if (!s.crew || now - s.receivedAt > liveMs) continue;
    const c = by.get(s.crew.code) ?? { name: s.crew.name, at: -Infinity, scores: [] };
    if (s.receivedAt >= c.at) {
      c.name = s.crew.name;
      c.at = s.receivedAt;
    }
    c.scores.push(s.score);
    by.set(s.crew.code, c);
  }
  return [...by.entries()]
    .map(([code, c]) => {
      const best = [...c.scores].sort((a, b) => b - a);
      const sum = best.slice(0, topN).reduce((a, b) => a + b, 0);
      return { code, name: c.name, live: best.length, energy: Math.round(sum / Math.max(1, Math.min(topN, best.length))), top: best[0] ?? 0 };
    })
    .sort((a, b) => b.energy - a.energy || b.live - a.live || a.code.localeCompare(b.code));
}

/** Primii doi, față în față. `shareA` = cât din bară ține primul (0,5 când amândoi sunt la 0). */
export function headToHead(
  standings: CrewStanding[],
): { a: CrewStanding; b: CrewStanding | null; shareA: number } | null {
  const [a, b] = standings;
  if (!a) return null;
  if (!b) return { a, b: null, shareA: 1 };
  const total = a.energy + b.energy;
  return { a, b, shareA: total ? a.energy / total : 0.5 };
}
