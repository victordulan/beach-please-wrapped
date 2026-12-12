// Crew: prieteni și grupuri fără cont. Logică pură (fără rețea) + lista locală bpw.crews (citită și de /mosh).
// Art. 9.5: un membru împarte DOAR porecla (curățată cu cleanNickname) și payload-ul de mai jos.
// Nicio poză, niciun id de media, nicio dată calendaristică, niciun id de telefon spre ceilalți.
import { PERSONA_IDS } from "@/lib/ai/personas";
import { localHHMM } from "@/lib/festival";
import { cleanNickname } from "@/lib/nickname";
import { slotById } from "@/lib/timetable";
import type { PersonaId, WrappedStats } from "@/lib/types";

export const DEMO_CREW_CODE = "DEMO42";
/** localStorage: crew-urile în care sunt, [{code, name}]. Scris doar după acordul de pe ecranul de intrare. */
export const CREWS_KEY = "bpw.crews";
/** Crew-urile se șterg pe server după atâtea zile (supabase/crew.sql, expires_at). */
export const CREW_TTL_DAYS = 7;
export const CREW_MAX_MEMBERS = 30;
/** Alfabetul codurilor (fără 0/O/1/I, ca să nu se încurce la dictat). Același ca în supabase/crew.sql. */
export const CREW_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

const MAX_SETS = 200;
const MAX_SET_MINUTES = 600;
const MAX_DAYS = 5;
const SLOT_ID_RE = /^[a-z0-9-]{1,40}$/;
const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type CrewSet = { slotId: string; minutes: number };

/** Exact ce vede crew-ul despre un membru, pe lângă poreclă. Cheile sunt aceleași ca lista albă din SQL. */
export type CrewPayload = {
  v: 1;
  sets: CrewSet[];
  topMosh: number | null; // 0–100
  daysPresent: number;
  latestShot: string | null; // „HH:MM”, ora festivalului
  persona: PersonaId | null;
};

export type CrewMember = {
  nickname: string;
  payload: CrewPayload | null; // null = încă fără Wrapped
  updatedAt: string | null;
  isMe: boolean;
};

/** Un crew, gata de afișat. expiresAt null = crew-ul demo (nu expiră). */
export type CrewData = {
  code: string;
  name: string | null;
  expiresAt: string | null;
  /** Doar dacă ești deja membru (crew_get refuză străinii); altfel [] și vezi doar memberCount. */
  members: CrewMember[];
  /** Câți sunt în crew (crew_info), vizibil și pentru cine încă n-a intrat. */
  memberCount?: number;
};

export type Companion = { member: CrewMember; slotIds: string[]; minutes: number };

export type CrewHighlights = {
  /** Setul la care a fost cea mai mare parte din crew (minim 2 oameni). */
  topSet: { slotId: string; artist: string | null; count: number; of: number } | null;
  topMosher: { member: CrewMember; score: number } | null;
  nightOwl: { member: CrewMember; time: string } | null;
  distinctSets: number;
  /** Câți membri au Wrapped (intră în comparație). */
  compared: number;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isPersona = (x: unknown): x is PersonaId => typeof x === "string" && (PERSONA_IDS as readonly string[]).includes(x);

function cleanSets(raw: { slotId: unknown; minutes: unknown }[]): CrewSet[] {
  const best = new Map<string, number>();
  for (const s of raw) {
    if (!s || typeof s.slotId !== "string" || !SLOT_ID_RE.test(s.slotId) || !isNum(s.minutes)) continue;
    const m = clamp(Math.round(s.minutes), 0, MAX_SET_MINUTES);
    best.set(s.slotId, Math.max(best.get(s.slotId) ?? 0, m));
  }
  return [...best].slice(0, MAX_SETS).map(([slotId, minutes]) => ({ slotId, minutes }));
}

/** Payload-ul de crew din Wrapped-ul meu. Construit explicit, câmp cu câmp: nimic altceva nu pleacă. */
export function crewPayloadFromStats(stats: WrappedStats, persona: PersonaId | null): CrewPayload {
  const label = stats.latestShot?.label ?? "";
  const at = stats.latestShot?.at;
  const latestShot = HHMM_RE.test(label) ? label : at && !Number.isNaN(at.getTime()) ? localHHMM(at) : null;
  return {
    v: 1,
    sets: cleanSets(stats.sets),
    topMosh: stats.topMosh && isNum(stats.topMosh.score) ? clamp(Math.round(stats.topMosh.score), 0, 100) : null,
    daysPresent: clamp(new Set(stats.daysPresent).size, 0, MAX_DAYS),
    latestShot,
    persona: isPersona(persona) ? persona : null,
  };
}

/** Payload-ul altcuiva, venit din baza de date: validat și curățat. null = fără Wrapped (sau stricat). */
export function parseCrewPayload(raw: unknown): CrewPayload | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.sets)) return null;
  return {
    v: 1,
    sets: cleanSets(r.sets.filter((s): s is { slotId: unknown; minutes: unknown } => !!s && typeof s === "object")),
    topMosh: isNum(r.topMosh) ? clamp(Math.round(r.topMosh), 0, 100) : null,
    daysPresent: isNum(r.daysPresent) ? clamp(Math.round(r.daysPresent), 0, MAX_DAYS) : 0,
    latestShot: typeof r.latestShot === "string" && HHMM_RE.test(r.latestShot) ? r.latestShot : null,
    persona: isPersona(r.persona) ? r.persona : null,
  };
}

/** Seturile comune (același slotId) și timpul împreună = suma minimelor. Ordinea: a mea. */
export function sharedWith(me: CrewPayload, other: CrewPayload): { slotIds: string[]; minutes: number } {
  const theirs = new Map(other.sets.map((s) => [s.slotId, s.minutes]));
  const slotIds: string[] = [];
  let minutes = 0;
  for (const s of me.sets) {
    const t = theirs.get(s.slotId);
    if (t === undefined) continue;
    slotIds.push(s.slotId);
    minutes += Math.min(s.minutes, t);
  }
  return { slotIds, minutes };
}

/** Cu cine ai stat cel mai mult: după minutele împreună, apoi după numărul de seturi, apoi alfabetic. */
export function rankCompanions(me: CrewPayload | null, others: CrewMember[]): Companion[] {
  if (!me) return [];
  return others
    .filter((m) => !m.isMe && m.payload)
    .map((member) => ({ member, ...sharedWith(me, member.payload!) }))
    .sort(
      (a, b) =>
        b.minutes - a.minutes || b.slotIds.length - a.slotIds.length || a.member.nickname.localeCompare(b.member.nickname, "ro"),
    );
}

/** Eroul „Cu cine ai stat cel mai mult”: primul din clasament, doar dacă ați stat împreună. 0 minute → null (fără „0m cu X”). */
export function topCompanion(ranked: Companion[]): Companion | null {
  return ranked.find((c) => c.minutes > 0) ?? null;
}

/** Ora în „noaptea festivalului”: 04:30 vine după 23:50 (orele dinainte de prânz = noaptea de dinainte). */
function nightMinutes(hhmm: string): number {
  const h = Number(hhmm.slice(0, 2));
  const m = Number(hhmm.slice(3, 5));
  return (h < 12 ? h + 24 : h) * 60 + m;
}

const slotStart = (id: string) => {
  const s = slotById(id);
  return s ? new Date(s.start).getTime() : Number.MAX_SAFE_INTEGER;
};

export function crewHighlights(members: CrewMember[]): CrewHighlights {
  const withPayload = members.filter((m): m is CrewMember & { payload: CrewPayload } => !!m.payload);

  const bySlot = new Map<string, { count: number; minutes: number }>();
  for (const m of withPayload) {
    for (const s of m.payload.sets) {
      const g = bySlot.get(s.slotId) ?? { count: 0, minutes: 0 };
      g.count += 1;
      g.minutes += s.minutes;
      bySlot.set(s.slotId, g);
    }
  }
  const best = [...bySlot]
    .filter(([, g]) => g.count >= 2)
    .sort(([ia, a], [ib, b]) => b.count - a.count || b.minutes - a.minutes || slotStart(ia) - slotStart(ib) || ia.localeCompare(ib))[0];
  const topSet = best
    ? { slotId: best[0], artist: slotById(best[0])?.artist ?? null, count: best[1].count, of: withPayload.length }
    : null;

  let topMosher: CrewHighlights["topMosher"] = null;
  let nightOwl: CrewHighlights["nightOwl"] = null;
  for (const m of withPayload) {
    const score = m.payload.topMosh;
    if (score !== null && (!topMosher || score > topMosher.score)) topMosher = { member: m, score };
    const t = m.payload.latestShot;
    if (t && (!nightOwl || nightMinutes(t) > nightMinutes(nightOwl.time))) nightOwl = { member: m, time: t };
  }

  return { topSet, topMosher, nightOwl, distinctSets: bySlot.size, compared: withPayload.length };
}

/** „Toți 5 ați fost la …” / „Amândoi …” / „3 din 5 …”. Artistul vine din program (data/), nu din cod. */
export function topSetLine(t: NonNullable<CrewHighlights["topSet"]>): string {
  const where = t.artist ?? "același set";
  if (t.count === t.of) return t.count === 2 ? `Amândoi ați fost la ${where}` : `Toți ${t.count} ați fost la ${where}`;
  return `${t.count} din ${t.of} ați fost la ${where}`;
}

/** 260 → „4h 20m”. */
export function fmtDuration(min: number): string {
  const m = Math.max(0, Math.round(min));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r}m`;
  return r ? `${h}h ${r}m` : `${h}h`;
}

/** Pluralul românesc: 1 set, 6 seturi, 20 de seturi, 101 seturi. */
export function plural(n: number, one: string, many: string): string {
  if (n === 1) return `1 ${one}`;
  const de = n >= 20 && (n % 100 === 0 || n % 100 >= 20);
  return `${n} ${de ? "de " : ""}${many}`;
}

export const setsTogether = (n: number) => `${plural(n, "set", "seturi")} împreună`;
export const membersLabel = (n: number) => plural(n, "membru", "membri");

/** „ ab-c 2d9 ” → „ABC2D9”. */
export function normalizeCrewCode(raw: string): string {
  return (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
}

export function isCrewCode(code: string): boolean {
  return code === DEMO_CREW_CODE || CODE_RE.test(code);
}

/** Numele unui crew, curățat ca porecla (32 de caractere). null = fără nume (sau unul interzis). */
export function cleanCrewName(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw.trim()) return null;
  const n = cleanNickname(raw, 32);
  return n === "Anonim" ? null : n;
}

/** „Dispare în 6 zile” / „în mai puțin de o zi”, din expires_at (nu mai e vizibil; ștergerea vine la curățenie). */
export function expiryLabel(expiresAt: string | null, now: Date = new Date()): string | null {
  const t = expiresAt ? new Date(expiresAt).getTime() : NaN;
  if (Number.isNaN(t)) return null;
  const left = t - now.getTime();
  if (left < 86_400_000) return "Dispare în mai puțin de o zi";
  return `Dispare în ${plural(Math.ceil(left / 86_400_000), "zi", "zile")}`;
}

// ── Lista locală bpw.crews ──────────────────────────────────────────────────────────────────────────
/** expiresAt: din crew_info (lipsește la intrările vechi). created: l-am creat, dar încă n-am intrat (fără acord dat). */
type StoredCrew = { code: string; name: string | null; expiresAt?: string; created?: true };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readStored(): StoredCrew[] {
  try {
    const raw: unknown = JSON.parse(storage()?.getItem(CREWS_KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: StoredCrew[] = [];
    for (const x of raw) {
      if (!x || typeof x !== "object") continue;
      const code = normalizeCrewCode(String((x as { code?: unknown }).code ?? ""));
      if (code === DEMO_CREW_CODE || !isCrewCode(code) || seen.has(code)) continue;
      const exp = (x as { expiresAt?: unknown }).expiresAt;
      const expiresAt = typeof exp === "string" && !Number.isNaN(Date.parse(exp)) ? exp : undefined;
      if (expiresAt && Date.parse(expiresAt) <= Date.now()) continue; // expirat: nu mai e vizibil pe server
      seen.add(code);
      const c: StoredCrew = { code, name: cleanCrewName((x as { name?: unknown }).name) };
      if (expiresAt) c.expiresAt = expiresAt;
      if ((x as { created?: unknown }).created === true) c.created = true;
      out.push(c);
    }
    return out;
  } catch {
    return [];
  }
}

function writeStored(list: StoredCrew[]): void {
  try {
    storage()?.setItem(CREWS_KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // stocare plină sau mod privat: lista se pierde, crew-ul rămâne pe server
  }
}

/** Crew-urile mele, din localStorage. Sigur pe server (listă goală), nu aruncă. Fără nume → codul. */
export function myCrews(): { code: string; name: string }[] {
  return readStored().map((c) => ({ code: c.code, name: c.name ?? c.code }));
}

function store(code: string, name: string | null, expiresAt: string | null | undefined, created: boolean): void {
  const c = normalizeCrewCode(code);
  if (c === DEMO_CREW_CODE || !isCrewCode(c)) return;
  const list = readStored();
  const prev = list.find((x) => x.code === c);
  const entry: StoredCrew = { code: c, name: cleanCrewName(name) ?? prev?.name ?? null };
  const exp = expiresAt ?? prev?.expiresAt;
  if (exp) entry.expiresAt = exp;
  if (created) entry.created = true;
  writeStored([entry, ...list.filter((x) => x.code !== c)]);
}

/** Adaugă sau actualizează un crew în care SUNT membru (primul = cel mai recent). Fără nume → îl păstrează pe cel știut. */
export function rememberCrew(code: string, name: string | null, expiresAt?: string | null): void {
  store(code, name, expiresAt, false);
}

/** Crew-ul abia creat de mine: rămâne în listă (nu se pierde codul), dar fără acord nu primește nimic de la mine. */
export function rememberCreatedCrew(code: string, name: string | null, expiresAt?: string | null): void {
  store(code, name, expiresAt, true);
}

/** L-am creat, dar încă n-am intrat în el. */
export function isNewCrew(code: string): boolean {
  const c = normalizeCrewCode(code);
  return readStored().some((x) => x.code === c && x.created === true);
}

export function forgetCrew(code: string): void {
  const c = normalizeCrewCode(code);
  writeStored(readStored().filter((x) => x.code !== c));
}

export function isMyCrew(code: string): boolean {
  const c = normalizeCrewCode(code);
  return readStored().some((x) => x.code === c);
}
