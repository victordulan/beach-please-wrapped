// Wrapped-ul din bilet (F3): scanările SIMULATE de la intrarea în scene (data/tickets-demo.json) → seturile exacte
// din program, plus aceleași statistici ca fluxul din poze (buildWrappedStats, neschimbat). Pur, fără DOM.
// În varianta reală, scanările vin din exportul de cashless/ticketing al organizatorului, pe codul biletului.
import tickets from "@/data/tickets-demo.json";
import badgesData from "@/data/badges.json";
import type { WrappedAI } from "@/lib/ai/schema";
import { FESTIVAL, festivalDay, localHHMM, OFFSET_MS, stageById } from "@/lib/festival";
import { buildWrappedStats } from "@/lib/stats";
import { SLOTS } from "@/lib/timetable";
import type { CapturedMedia, PersonaId, SetMatch, SetSlot, WrappedStats } from "@/lib/types";
import { type Badge, matchFromSlot, withDayRange } from "@/lib/wrapped/flow";

export type GateScan = { stageId: string; in: string; out: string }; // ISO cu +03:00
export type TicketProfile = {
  id: string;
  persona: PersonaId;
  scans: GateScan[];
  wristband: { topUps: number; spendByCategory: Record<string, number> };
  ai: WrappedAI;
};
export type TicketWristband = { entries: number; topUps: number; topSpend: string | null };
export type TicketWrapped = {
  code: string;
  shortCode: string;
  profileId: string;
  persona: PersonaId;
  ai: WrappedAI;
  scans: GateScan[]; // ordonate după `in`
  stats: WrappedStats;
  badges: string[];
  wristband: TicketWristband;
  simulated: true;
};

/** Eticheta de pe fiecare ecran și din fiecare PNG: datele nu sunt ale nimănui (Art. 9.5). O sursă, și pentru demo. */
export { SIMULATED_LABEL } from "@/lib/simulated";
export const MIN_OVERLAP_MIN = 15;

const PROFILES = tickets.profiles as TicketProfile[];
const CODES = tickets.codes as Record<string, string>;
export const TICKET_CODES: string[] = Object.keys(CODES);
export const TICKET_CODE_PREFIX: string = tickets.codePrefix;
export const TICKET_LINK_EXP_SEC: number = Math.floor(Date.parse(tickets.linkExpires) / 1000);

const MIN = 60_000;
const ms = (iso: string) => Date.parse(iso);

/**
 * Un slot intră dacă e pe scena scanată și suprapunerea cu scanarea ≥ min(15 min, jumătate din slot).
 * Același slot din mai multe scanări (a ieșit și a revenit) → un singur set, minutele adunate (plafonate la slot).
 */
export function scansToMatches(scans: GateScan[], slots: SetSlot[]): SetMatch[] {
  const by = new Map<string, SetMatch>();
  for (const sc of scans) {
    const a = ms(sc.in);
    const b = ms(sc.out);
    if (!(b > a)) continue;
    for (const slot of slots) {
      if (slot.stageId !== sc.stageId) continue;
      const s = ms(slot.start);
      const e = ms(slot.end);
      const from = Math.max(s, a);
      const to = Math.min(e, b);
      const overlap = (to - from) / MIN;
      if (overlap <= 0 || overlap < Math.min(MIN_OVERLAP_MIN, (e - s) / MIN / 2)) continue;
      const cap = Math.max(1, Math.round((e - s) / MIN));
      const prev = by.get(slot.id);
      if (!prev) {
        by.set(slot.id, { ...matchFromSlot(slot), firstAt: new Date(from), lastAt: new Date(to), minutes: Math.min(cap, Math.round(overlap)) });
      } else {
        prev.minutes = Math.min(cap, prev.minutes + Math.round(overlap));
        if (from < prev.firstAt.getTime()) prev.firstAt = new Date(from);
        if (to > prev.lastAt.getTime()) prev.lastAt = new Date(to);
      }
    }
  }
  return [...by.values()].sort((x, y) => x.firstAt.getTime() - y.firstAt.getTime());
}

/** Puncte de timp (intrare și ieșire), doar pentru buildWrappedStats și withDayRange. Nu sunt poze. */
export function scanMedia(scans: GateScan[]): CapturedMedia[] {
  return scans.flatMap((s, k) =>
    (["in", "out"] as const).map((side) => ({
      id: `scan-${k}-${side}`,
      file: new File([], `scan-${k}-${side}.scan`),
      kind: "photo" as const,
      capturedAt: new Date(s[side]),
      timeSource: "none" as const,
    })),
  );
}

/** Începutul zilei de festival (miezul nopții local) a momentului `t`, în ms UTC; null în afara festivalului. */
function dayMidnightUtc(t: number): number | null {
  if (festivalDay(new Date(t)) === null) return null;
  const local = new Date(t + OFFSET_MS);
  let mid = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  if (local.getUTCHours() < FESTIVAL.dayEndHour) mid -= 24 * 3600_000;
  return mid - OFFSET_MS;
}

/** Zilele distincte cu o scanare care atinge 20:00–21:15 (ora festivalului) din acea zi. */
export function goldenDays(scans: GateScan[]): number {
  const days = new Set<number>();
  for (const sc of scans) {
    const a = ms(sc.in);
    const b = ms(sc.out);
    const mid = dayMidnightUtc(a);
    if (mid === null) continue;
    const g0 = mid + 20 * 3600_000;
    const g1 = mid + (21 * 60 + 15) * MIN;
    if (a < g1 && b > g0) days.add(mid);
  }
  return days.size;
}

/**
 * Cât ai stat efectiv în fața scenei, din `overlap` minute de zonă scanată (intrare → ieșire).
 * Scanarea spune doar că erai în zona scenei, nu că ai stat tot setul: estimăm determinist (hash pe set + scanare),
 * între 15 minute și 90% din suprapunere, ca „ai stat tot setul” să nu apară la toată lumea.
 * Varianta reală: punctele de localizare ale brățării, minut cu minut. Date SIMULATE (data/tickets-demo.json).
 */
export function dwellMinutes(slotId: string, scanIn: string, overlap: number): number {
  if (overlap <= MIN_OVERLAP_MIN) return overlap;
  let h = 2166136261;
  for (const ch of `${slotId}|${scanIn}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const r = (h >>> 0) / 4294967296; // [0, 1)
  const hi = Math.max(MIN_OVERLAP_MIN, Math.floor(overlap * 0.9));
  return Math.min(overlap - 1, MIN_OVERLAP_MIN + Math.floor(r * (hi - MIN_OVERLAP_MIN + 1)));
}

export function ticketStats(scans: GateScan[], slots: SetSlot[] = SLOTS): WrappedStats {
  const media = scanMedia(scans);
  const firstScan = scans[0]?.in ?? "";
  const matches = scansToMatches(scans, slots).map((m) => ({ ...m, minutes: dwellMinutes(m.slotId, firstScan, m.minutes) }));
  const base = buildWrappedStats(media, matches, []);
  return withDayRange(
    { ...base, photoCount: 0, videoCount: 0, undatedCount: 0, inWindowCount: 0, goldenHourCount: goldenDays(scans) },
    media,
  );
}

/** Badge-urile al căror interval atinge o scanare din ziua `day` (cea mai lungă zi: badge-ul stă pe slide-ul ei). */
export function ticketBadges(scans: GateScan[], day: number | null, badges: Badge[] = badgesData as Badge[]): string[] {
  if (day === null) return [];
  const ofDay = scans.filter((s) => festivalDay(new Date(s.in)) === day);
  return badges
    .filter((bd) => ofDay.some((s) => ms(s.in) <= ms(bd.end) && ms(s.out) >= ms(bd.start)))
    .map((bd) => bd.title);
}

const norm = (s: string) => s.slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, "");
const BY_NORM = new Map(TICKET_CODES.map((c) => [norm(c), c]));
const PREFIX = norm(TICKET_CODE_PREFIX);

/** Codul întreg („BP26-J1”, „bp26 j1”) sau scurt („J1”, cel de pe cartonaș). Necunoscut → null. */
export function lookupTicket(code: string | null | undefined): { code: string; profile: TicketProfile } | null {
  if (typeof code !== "string") return null;
  const n = norm(code);
  if (!n) return null;
  const full = BY_NORM.get(n) ?? BY_NORM.get(PREFIX + n);
  const profile = full ? PROFILES.find((p) => p.id === CODES[full]) : undefined;
  return full && profile ? { code: full, profile } : null;
}

const CATEGORY: Record<string, string> = { food: "mâncare", drinks_non_alcoholic: "băuturi răcoritoare", merch: "merch" };
function topSpendOf(spend: Record<string, number>): string | null {
  const top = Object.entries(spend)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])[0];
  return top ? (CATEGORY[top[0]] ?? top[0]) : null;
}

export const shortCodeOf = (code: string) => (code.startsWith(TICKET_CODE_PREFIX) ? code.slice(TICKET_CODE_PREFIX.length) : code);

export function buildTicketWrapped(code: string): TicketWrapped | null {
  const hit = lookupTicket(code);
  if (!hit) return null;
  const { profile } = hit;
  const scans = [...profile.scans].sort((a, b) => ms(a.in) - ms(b.in));
  const stats = ticketStats(scans);
  return {
    code: hit.code,
    shortCode: shortCodeOf(hit.code),
    profileId: profile.id,
    persona: profile.persona,
    ai: profile.ai,
    scans,
    stats,
    badges: ticketBadges(scans, stats.longestDay?.day ?? null),
    wristband: {
      entries: stats.daysPresent.length,
      topUps: profile.wristband.topUps,
      topSpend: topSpendOf(profile.wristband.spendByCategory),
    },
    simulated: true,
  };
}

export function scanRows(scans: GateScan[]): { day: number; stage: string; from: string; to: string }[] {
  return [...scans]
    .sort((a, b) => ms(a.in) - ms(b.in))
    .map((s) => ({
      day: festivalDay(new Date(s.in)) ?? 0,
      stage: stageById(s.stageId)?.name ?? s.stageId,
      from: localHHMM(new Date(s.in)),
      to: localHHMM(new Date(s.out)),
    }));
}

export const ticketNotice = (code: string) => `Bilet ${code} · date simulate de brățară`;

const ERRORS: Record<string, string> = {
  expired: "Linkul ăsta a expirat. Poți face Wrapped-ul din pozele tale.",
  invalid: "Linkul nu e valid (poate s-a tăiat la copiere). Scrie codul de pe cartonaș.",
  unknown: "Biletul ăsta nu e în demo. Verifică codul de pe cartonaș.",
};

/** Textul pentru ?eroare=… (de la /t/[token]). null/"" → null; motiv necunoscut → textul pentru „invalid”. */
export function ticketErrorText(reason: string | null | undefined): string | null {
  if (!reason) return null;
  return Object.hasOwn(ERRORS, reason) ? ERRORS[reason] : ERRORS.invalid;
}
