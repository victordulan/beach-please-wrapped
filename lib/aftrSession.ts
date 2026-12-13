// Importul unei sesiuni AFTR (export iOS „Mod festival” sau „Simulare GPS”), contractul v1 din gps-demo/visits-demo.json.
// Pur, fără DOM, fără rețea. Fișierul e dat de utilizator: îl validăm strict și NU e dovadă de prezență sau bilet.
//
// API:
//   type AftrSource = "gps" | "replay"
//   type AftrFestivalId = "test" | "bp2026"
//   type AftrSession = { version: 1; source: AftrSource; festivalId: AftrFestivalId; visits: GateScan[] }
//   type AftrParseResult = { ok: true; session: AftrSession } | { ok: false; error: string }   // error: română, pentru UI
//   const AFTR_MAX_BYTES = 102400, AFTR_MAX_VISITS = 2000
//   const AFTR_STAGE_IDS: Record<AftrFestivalId, readonly string[]>   // bp2026 = scenele din data/, test = ["test"]
//   function parseAftrSession(text: string): AftrParseResult
//   function isoToMs(iso: string): number | null   // ISO 8601 cu fus explicit (Z sau ±HH:MM), altfel null
import { FESTIVAL } from "@/lib/festival";
import type { GateScan } from "@/lib/ticketWrapped";

export type AftrSource = "gps" | "replay";
export type AftrFestivalId = "test" | "bp2026";
export type AftrSession = { version: 1; source: AftrSource; festivalId: AftrFestivalId; visits: GateScan[] };
export type AftrParseResult = { ok: true; session: AftrSession } | { ok: false; error: string };

export const AFTR_MAX_BYTES = 100 * 1024;
export const AFTR_MAX_VISITS = 2000;
export const AFTR_STAGE_IDS: Record<AftrFestivalId, readonly string[]> = {
  bp2026: FESTIVAL.stages.map((s) => s.id),
  test: ["test"],
};

const TOP_KEYS = ["version", "source", "festivalId", "visits"] as const;
const VISIT_KEYS = ["stageId", "in", "out"] as const;
const SOURCES: readonly string[] = ["gps", "replay"];
const FESTIVALS: readonly string[] = ["test", "bp2026"];

const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:Z|([+-])(\d{2}):(\d{2}))$/;
const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Momentul (ms UTC) unui ISO 8601 cu fus explicit. Ora fără fus, datele imposibile sau alt format → null. */
export function isoToMs(iso: string): number | null {
  if (typeof iso !== "string") return null;
  const m = ISO.exec(iso);
  if (!m) return null;
  const [y, mo, d, h, mi] = [1, 2, 3, 4, 5].map((k) => Number(m[k]));
  const s = m[6] ? Number(m[6]) : 0;
  const frac = m[7] ? Number(m[7].padEnd(3, "0")) : 0;
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo) || h > 23 || mi > 59 || s > 59) return null;
  let offsetMin = 0;
  if (m[8]) {
    const oh = Number(m[9]);
    const om = Number(m[10]);
    if (oh > 14 || om > 59) return null;
    offsetMin = (m[8] === "-" ? -1 : 1) * (oh * 60 + om);
  }
  const t = Date.UTC(y, mo - 1, d, h, mi, s, frac) - offsetMin * 60_000;
  return Number.isFinite(t) ? t : null;
}

const fail = (error: string): AftrParseResult => ({ ok: false, error });
const isPlain = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const extraKey = (o: Record<string, unknown>, allowed: readonly string[]) => Object.keys(o).find((k) => !allowed.includes(k));

/** Validează local textul unui fișier de sesiune AFTR (v1). Nu trimite nimic nicăieri. */
export function parseAftrSession(text: string): AftrParseResult {
  if (typeof text !== "string") return fail("Fișierul e gol sau nu e un fișier de sesiune AFTR.");
  if (text.length > AFTR_MAX_BYTES || new TextEncoder().encode(text).length > AFTR_MAX_BYTES) {
    return fail(`Fișierul e prea mare (maximum ${AFTR_MAX_BYTES / 1024} KB).`);
  }
  if (text.trim() === "") return fail("Fișierul e gol sau nu e un fișier de sesiune AFTR.");
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return fail("Fișierul nu e JSON valid. Alege exportul din AFTR („Exportă sesiunea”).");
  }
  if (!isPlain(raw)) return fail("Fișierul nu are forma unei sesiuni AFTR.");
  const extra = extraKey(raw, TOP_KEYS);
  if (extra !== undefined) return fail(`Fișierul are un câmp nepermis: „${extra}”.`);
  const missing = TOP_KEYS.find((k) => !Object.hasOwn(raw, k));
  if (missing) return fail(`Lipsește câmpul „${missing}”.`);
  if (raw.version !== 1) return fail(`Versiune necunoscută (${JSON.stringify(raw.version)}). AFTR citește doar versiunea 1.`);
  if (typeof raw.source !== "string" || !SOURCES.includes(raw.source)) return fail("Sursa trebuie să fie „gps” sau „replay”.");
  if (typeof raw.festivalId !== "string" || !FESTIVALS.includes(raw.festivalId)) return fail("Festivalul trebuie să fie „test” sau „bp2026”.");
  const festivalId = raw.festivalId as AftrFestivalId;
  if (!Array.isArray(raw.visits)) return fail("Câmpul „visits” trebuie să fie o listă de vizite.");
  if (raw.visits.length === 0) return fail("Sesiunea nu are nicio vizită încheiată.");
  if (raw.visits.length > AFTR_MAX_VISITS) return fail(`Prea multe vizite (maximum ${AFTR_MAX_VISITS}).`);

  const allowed = AFTR_STAGE_IDS[festivalId];
  const visits: GateScan[] = [];
  for (let k = 0; k < raw.visits.length; k++) {
    const item: unknown = raw.visits[k];
    const at = `Vizita ${k + 1}`;
    if (!isPlain(item)) return fail(`${at} nu are forma { stageId, in, out }.`);
    const bad = extraKey(item, VISIT_KEYS);
    if (bad !== undefined) return fail(`${at} are un câmp nepermis: „${bad}”.`);
    const { stageId, in: a, out: b } = item;
    if (typeof stageId !== "string" || !allowed.includes(stageId)) {
      return fail(`${at}: scenă necunoscută (${JSON.stringify(stageId ?? null)}). Permise: ${allowed.join(", ")}.`);
    }
    if (typeof a !== "string" || isoToMs(a) === null) return fail(`${at}: ora de intrare lipsește, e invalidă sau nu are fus orar.`);
    if (typeof b !== "string" || isoToMs(b) === null) return fail(`${at}: ora de ieșire lipsește, e invalidă sau nu are fus orar.`);
    if (!((isoToMs(b) as number) > (isoToMs(a) as number))) return fail(`${at}: ora de ieșire trebuie să fie după ora de intrare.`);
    visits.push({ stageId, in: a, out: b });
  }
  return { ok: true, session: { version: 1, source: raw.source as AftrSource, festivalId, visits } };
}
