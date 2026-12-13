// Timpul în zona scenelor, din intervale (vizite GPS validate SAU scanările simulate ale unui bilet; sursele nu se adună).
// Pur, fără DOM. Calculul e în ms din ISO cu fus (și peste miezul nopții); rotunjirea se face doar la final.
//
// Reguli:
// - intervalele invalide (fără ieșire, ieșire ≤ intrare, oră fără fus, scenă necunoscută) nu adaugă nimic → ignoredCount;
// - bp2026: se taie la fereastra festivalului (data/bp2026-timetable.json); „test”: doar scena „test”, fără program;
// - pe aceeași scenă, duplicatele, suprapunerile și intervalele lipite se unesc; un gol rămâne gol (nu e revenire);
// - timpul în care două scene se suprapun e incert: iese din totaluri (ambiguousMs) și nu se dublează;
// - revenire = vizită la o scenă deja vizitată în aceeași noapte, cu o vizită la altă scenă între ele (dovada ieșirii);
// - noaptea de festival: momentele de până la FESTIVAL.dayEndHour (08:00, București) țin de seara precedentă;
// - minutele asociate seturilor = intersecția cu programul, doar pentru seturile eligibile după scansToMatches
//   (fără reducerea demonstrativă dwellMinutes).
//
// API:
//   type StageTimeSource = AftrSource | "tickets"
//   type StageVisit = GateScan & { ms: number; ambiguousMs: number; night: string }   // in/out = ISO UTC, partea atribuită
//   type StageShare = { stageId: string; name: string; ms: number; minutes: number; share: number }   // share 0–100
//   type StageTimeSummary = { omit: false; festivalId; source; totalMs; totalMinutes; stages: StageShare[] (desc);
//     topStageIds: string[]; dominantStageId: string | null; tie: boolean; visits: StageVisit[]; visitCount;
//     returns: { stageId; at }[]; returnCount; stageChanges; days; longestVisit: StageVisit; lastExit: { stageId; at };
//     ambiguousMs; ambiguous; ignoredCount; setMs; setMinutes; sets: SetMatch[] }
//   type StageTimeOmit = { omit: true; reason: "no-valid-visits"; festivalId; source; ignoredCount }
//   type StageTimeResult = StageTimeSummary | StageTimeOmit
//   function stageTime(visits: readonly GateScan[], opts: { festivalId: AftrFestivalId; source: StageTimeSource; slots?: SetSlot[] }): StageTimeResult
//   function stageTimeOfSession(session: AftrSession): StageTimeResult
//   function stageTimeOfTicket(ticket: Pick<TicketWrapped, "scans">): StageTimeResult
//   function stageDisplayName(stageId: string, festivalId: AftrFestivalId): string
//   const TEST_STAGE_NAME = "Zonă de test"
import { type AftrFestivalId, type AftrSession, type AftrSource, isoToMs } from "@/lib/aftrSession";
import { FESTIVAL, stageById, stagePriorityOf } from "@/lib/festival";
import { type GateScan, scansToMatches, type TicketWrapped } from "@/lib/ticketWrapped";
import { SLOTS } from "@/lib/timetable";
import type { SetMatch, SetSlot } from "@/lib/types";

export type StageTimeSource = AftrSource | "tickets";
export type StageVisit = GateScan & { ms: number; ambiguousMs: number; night: string };
export type StageShare = { stageId: string; name: string; ms: number; minutes: number; share: number };
export type StageTimeSummary = {
  omit: false;
  festivalId: AftrFestivalId;
  source: StageTimeSource;
  totalMs: number;
  totalMinutes: number;
  stages: StageShare[];
  topStageIds: string[];
  dominantStageId: string | null;
  tie: boolean;
  visits: StageVisit[];
  visitCount: number;
  returns: { stageId: string; at: string }[];
  returnCount: number;
  stageChanges: number;
  days: number;
  longestVisit: StageVisit;
  lastExit: { stageId: string; at: string };
  ambiguousMs: number;
  ambiguous: boolean;
  ignoredCount: number;
  setMs: number;
  setMinutes: number;
  sets: SetMatch[];
};
export type StageTimeOmit = { omit: true; reason: "no-valid-visits"; festivalId: AftrFestivalId; source: StageTimeSource; ignoredCount: number };
export type StageTimeResult = StageTimeSummary | StageTimeOmit;

export const TEST_STAGE_NAME = "Zonă de test";

const MIN = 60_000;
type Iv = { a: number; b: number };

export function stageDisplayName(stageId: string, festivalId: AftrFestivalId): string {
  if (festivalId === "test") return TEST_STAGE_NAME;
  return stageById(stageId)?.name ?? stageId;
}

const stageIdsOf = (festivalId: AftrFestivalId): string[] => (festivalId === "test" ? ["test"] : FESTIVAL.stages.map((s) => s.id));

function merge(list: Iv[]): Iv[] {
  const sorted = [...list].sort((x, y) => x.a - y.a || x.b - y.b);
  const out: Iv[] = [];
  for (const iv of sorted) {
    const last = out[out.length - 1];
    if (last && iv.a <= last.b) last.b = Math.max(last.b, iv.b);
    else out.push({ ...iv });
  }
  return out;
}

/** `iv` minus intervalele (unite, sortate) din `cut`. */
function subtract(iv: Iv, cut: Iv[]): Iv[] {
  const out: Iv[] = [];
  let a = iv.a;
  for (const c of cut) {
    if (c.b <= a) continue;
    if (c.a >= iv.b) break;
    if (c.a > a) out.push({ a, b: Math.min(c.a, iv.b) });
    a = Math.max(a, c.b);
    if (a >= iv.b) break;
  }
  if (a < iv.b) out.push({ a, b: iv.b });
  return out;
}

const len = (list: Iv[]) => list.reduce((n, iv) => n + (iv.b - iv.a), 0);
const iso = (t: number) => new Date(t).toISOString();

const YMD = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Bucharest", year: "numeric", month: "2-digit", day: "2-digit" });
/** Noaptea de festival (data serii, la București): 01:30 pe 11 iulie → „2026-07-10”. */
function nightOf(t: number): string {
  const parts = YMD.formatToParts(new Date(t - FESTIVAL.dayEndHour * 3600_000));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function stageTime(
  visits: readonly GateScan[],
  opts: { festivalId: AftrFestivalId; source: StageTimeSource; slots?: SetSlot[] },
): StageTimeResult {
  const { festivalId, source } = opts;
  const slots = opts.slots ?? (festivalId === "bp2026" ? SLOTS : []);
  const allowed = stageIdsOf(festivalId);
  const lo = festivalId === "bp2026" ? Date.parse(FESTIVAL.windowStart) : -Infinity;
  const hi = festivalId === "bp2026" ? Date.parse(FESTIVAL.windowEnd) : Infinity;

  // 1. validare + fereastra festivalului
  let ignoredCount = 0;
  const byStage = new Map<string, Iv[]>();
  for (const v of visits) {
    const a0 = v && typeof v.in === "string" ? isoToMs(v.in) : null;
    const b0 = v && typeof v.out === "string" ? isoToMs(v.out) : null;
    if (!v || typeof v.stageId !== "string" || !allowed.includes(v.stageId) || a0 === null || b0 === null || !(b0 > a0)) {
      ignoredCount++;
      continue;
    }
    const a = Math.max(a0, lo);
    const b = Math.min(b0, hi);
    if (!(b > a)) {
      ignoredCount++;
      continue;
    }
    byStage.set(v.stageId, [...(byStage.get(v.stageId) ?? []), { a, b }]);
  }

  // 2. unire pe aceeași scenă; 3. scoaterea porțiunilor în care alte scene se suprapun
  const merged = new Map([...byStage].map(([id, list]) => [id, merge(list)]));
  const pieces: { stageId: string; iv: Iv }[] = [];
  const out: StageVisit[] = [];
  for (const [stageId, list] of merged) {
    const others = merge([...merged].filter(([id]) => id !== stageId).flatMap(([, l]) => l));
    for (const iv of list) {
      const own = subtract(iv, others);
      const ms = len(own);
      if (ms <= 0) continue;
      for (const p of own) pieces.push({ stageId, iv: p });
      const a = own[0].a;
      const b = own[own.length - 1].b;
      out.push({ stageId, in: iso(a), out: iso(b), ms, ambiguousMs: iv.b - iv.a - ms, night: nightOf(a) });
    }
  }
  const unionMs = len(merge([...merged.values()].flat()));
  const totalMs = pieces.reduce((n, p) => n + (p.iv.b - p.iv.a), 0);
  const ambiguousMs = unionMs - totalMs;
  if (totalMs <= 0 || out.length === 0) return { omit: true, reason: "no-valid-visits", festivalId, source, ignoredCount };

  out.sort((x, y) => Date.parse(x.in) - Date.parse(y.in) || stagePriorityOf(x.stageId) - stagePriorityOf(y.stageId));

  // 4. reveniri și schimbări de scenă, în aceeași noapte
  const returns: { stageId: string; at: string }[] = [];
  let stageChanges = 0;
  const seen = new Map<string, Set<string>>();
  for (let k = 0; k < out.length; k++) {
    const v = out[k];
    const prev = k > 0 && out[k - 1].night === v.night ? out[k - 1] : null;
    const night = seen.get(v.night) ?? new Set<string>();
    if (prev && prev.stageId !== v.stageId) {
      stageChanges++;
      if (night.has(v.stageId)) returns.push({ stageId: v.stageId, at: v.in });
    }
    night.add(v.stageId);
    seen.set(v.night, night);
  }

  // 5. pe scene
  const msBy = new Map<string, number>();
  for (const p of pieces) msBy.set(p.stageId, (msBy.get(p.stageId) ?? 0) + (p.iv.b - p.iv.a));
  const stages: StageShare[] = allowed
    .map((stageId) => {
      const ms = msBy.get(stageId) ?? 0;
      return { stageId, name: stageDisplayName(stageId, festivalId), ms, minutes: Math.round(ms / MIN), share: Math.round((ms * 100) / totalMs) };
    })
    .sort((x, y) => y.ms - x.ms || stagePriorityOf(x.stageId) - stagePriorityOf(y.stageId));
  // egalitate la rezoluția afișată: minute, sau secunde când totalul e sub un minut
  const res = totalMs >= MIN ? MIN : 1000;
  const top = Math.round(stages[0].ms / res);
  const topStageIds = stages.filter((s) => s.ms > 0 && Math.round(s.ms / res) === top).map((s) => s.stageId);
  const tie = topStageIds.length > 1;

  // 6. seturi eligibile (criteriul scansToMatches), minute = intersecția exactă cu programul
  const pieceScans: GateScan[] = pieces.map((p) => ({ stageId: p.stageId, in: iso(p.iv.a), out: iso(p.iv.b) }));
  const slotOf = new Map(slots.map((s) => [s.id, s]));
  let setMs = 0;
  const sets = scansToMatches(pieceScans, slots).map((m) => {
    const slot = slotOf.get(m.slotId);
    const s = slot ? Date.parse(slot.start) : 0;
    const e = slot ? Date.parse(slot.end) : 0;
    const overlap = pieces
      .filter((p) => p.stageId === m.stageId)
      .reduce((n, p) => n + Math.max(0, Math.min(e, p.iv.b) - Math.max(s, p.iv.a)), 0);
    setMs += overlap;
    return { ...m, minutes: Math.round(overlap / MIN) };
  });

  const longestVisit = out.reduce((best, v) => (v.ms > best.ms ? v : best), out[0]);
  const last = out.reduce((best, v) => (Date.parse(v.out) > Date.parse(best.out) ? v : best), out[0]);

  return {
    omit: false,
    festivalId,
    source,
    totalMs,
    totalMinutes: Math.round(totalMs / MIN),
    stages,
    topStageIds,
    dominantStageId: tie ? null : stages[0].stageId,
    tie,
    visits: out,
    visitCount: out.length,
    returns,
    returnCount: returns.length,
    stageChanges,
    days: new Set(out.map((v) => v.night)).size,
    longestVisit,
    lastExit: { stageId: last.stageId, at: last.out },
    ambiguousMs,
    ambiguous: ambiguousMs > 0,
    ignoredCount,
    setMs,
    setMinutes: Math.round(setMs / MIN),
    sets,
  };
}

/** Sesiunea importată (deja validată de parseAftrSession). Nu devine bilet. */
export function stageTimeOfSession(session: AftrSession): StageTimeResult {
  return stageTime(session.visits, { festivalId: session.festivalId, source: session.source });
}

/** Scanările simulate ale unui bilet (data/tickets-demo.json), separat de GPS. */
export function stageTimeOfTicket(ticket: Pick<TicketWrapped, "scans">): StageTimeResult {
  return stageTime(ticket.scans, { festivalId: "bp2026", source: "tickets" });
}
