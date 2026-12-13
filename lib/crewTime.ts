// Cardul „Crew: cu cine ai stat cel mai mult” (crewtop, 13 dec): timpul petrecut împreună, din ping-urile de locație
// ale membrilor aceluiași crew. Contractul cu sesiunea GPS e în app-wrapped/CLAUDE.md (13 dec, L2 → sesiunea GPS).
// Regula: ferestre de 5 minute; doi oameni sunt împreună într-o fereastră dacă au amândoi un ping în ea și sunt în
// aceeași `zone` sau la ≤ 40 m + min(Σ accuracyM, 60). Minute = ferestre × 5. Numele sunt porecle din crew.

export type LocationPing = { memberId: string; at: string | Date; zone?: string; lat?: number; lon?: number; accuracyM?: number };
export type Companion = { memberId: string; name: string; minutes: number };

export const WINDOW_MIN = 5;
const WINDOW_MS = WINDOW_MIN * 60_000;
const NEAR_M = 40;
const ACCURACY_CAP_M = 60;
export const TOP_MAX = 5;

/** Distanța pe sferă (m) între două puncte lat/lon. */
export function haversineM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6_371_000;
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Ping-urile pe ferestre de 5 minute (cheia = indexul ferestrei); datele stricate rămân deoparte. */
function byWindow(pings: readonly LocationPing[]): Map<number, LocationPing[]> {
  const out = new Map<number, LocationPing[]>();
  for (const p of pings ?? []) {
    const t = new Date(p?.at as string).getTime();
    if (!Number.isFinite(t)) continue;
    const w = Math.floor(t / WINDOW_MS);
    const list = out.get(w);
    if (list) list.push(p);
    else out.set(w, [p]);
  }
  return out;
}

function near(a: LocationPing, b: LocationPing): boolean {
  if (a.zone && b.zone && a.zone === b.zone) return true;
  if (!num(a.lat) || !num(a.lon) || !num(b.lat) || !num(b.lon)) return false;
  const acc = Math.min(ACCURACY_CAP_M, Math.max(0, num(a.accuracyM) ? a.accuracyM : 0) + Math.max(0, num(b.accuracyM) ? b.accuracyM : 0));
  return haversineM(a.lat, a.lon, b.lat, b.lon) <= NEAR_M + acc;
}

/** Minutele petrecute împreună de doi membri: ferestrele comune în care au fost aproape, × 5. */
export function minutesTogether(a: readonly LocationPing[], b: readonly LocationPing[]): number {
  const A = byWindow(a);
  const B = byWindow(b);
  let windows = 0;
  for (const [w, pa] of A) {
    const pb = B.get(w);
    if (pb && pa.some((x) => pb.some((y) => near(x, y)))) windows++;
  }
  return windows * WINDOW_MIN;
}

/** Top 5 oameni cu care ai stat cel mai mult (desc; egalitate → nume), fără tine și fără cei cu 0 minute. */
export function topCompanions(meId: string, pingsByMember: Record<string, readonly LocationPing[]>, names: Record<string, string>): Companion[] {
  const mine = pingsByMember?.[meId];
  if (!mine?.length) return [];
  const out: Companion[] = [];
  for (const [id, pings] of Object.entries(pingsByMember)) {
    if (id === meId) continue;
    const minutes = minutesTogether(mine, pings);
    if (minutes > 0) out.push({ memberId: id, name: names?.[id]?.trim() || "Prieten", minutes });
  }
  return out.sort((x, y) => y.minutes - x.minutes || x.name.localeCompare(y.name, "ro")).slice(0, TOP_MAX);
}

/**
 * Ping-urile crew-ului (de la sesiunea GPS). Încă fără backend GPS: null, deci fluxul real arată invitația
 * („Fă-ți crew-ul și află cu cine ai stat cel mai mult”). Când vine backend-ul, doar funcția asta se schimbă.
 */
export async function loadCrewPings(code: string): Promise<Record<string, LocationPing[]> | null> {
  void code;
  return null;
}
