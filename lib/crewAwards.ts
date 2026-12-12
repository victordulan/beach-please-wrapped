// F14 „Premiile găștii”: premii pentru crew, scrise de AI din cifre anonime. Logică pură (fără rețea), testată.
//
// Art. 9.5: la AI pleacă DOAR AwardStats: membrii redenumiți M1…Mn și cifre. Fără porecle, fără slotId-uri, fără
// artiști, fără date calendaristice, fără codul sau numele crew-ului. Poreclele le pune la loc telefonul (applyNames).
// Anti-halucinație: fiecare premiu de la AI e verificat separat (validateAwards) și aruncat dacă pomenește un membru
// netrimis, dacă premiază pe cineva care nu e lider la cifra lui sau dacă scrie o cifră care nu e în date.
// Cifra afișată lângă premiu nu o scrie niciodată AI-ul: o formatează telefonul din statKey.
import type { PersonaId } from "@/lib/types";
import { type CrewMember, type CrewPayload, crewHighlights, DEMO_CREW_CODE, fmtDuration, sharedWith } from "@/lib/crew";
import { DEMO_NOMINEE } from "@/lib/crewDemo";
import { localHHMM } from "@/lib/festival";
import { slotById } from "@/lib/timetable";

export const AWARD_STAT_KEYS = ["latestShot", "topMosh", "companion", "sets", "lateSets", "days", "crewSet", "minutes"] as const;
export type AwardStatKey = (typeof AWARD_STAT_KEYS)[number];
export const MIN_AWARDS = 4;
export const MAX_AWARDS = 6;
export const MAX_PER_MEMBER = 2;
export const TITLE_MAX = 40;
export const REASON_MAX = 90;
/** Câștigătorul după reguli la aceste cifre e mereu în lista finală (demo-ul rămâne determinist). */
export const PINNED: readonly AwardStatKey[] = ["latestShot", "topMosh"];
/** localStorage: { [code]: { key, awards, at } }, max 10 crew-uri, doar M-id-uri (fără porecle). */
export const AWARDS_CACHE_KEY = "bpw.crewAwards";
const MAX_MEMBERS = 30;

export type AwardMemberStats = {
  id: string;
  sets: number;
  minutes: number;
  days: number;
  latestShot: string | null;
  topMosh: number | null;
  persona: PersonaId | null;
  lateSets: number;
  crewSet: number | null;
  companion: { id: string; minutes: number; sets: number } | null;
};
export type AwardStats = {
  crewSize: number;
  distinctSets: number;
  crewSet: { count: number; of: number } | null;
  members: AwardMemberStats[];
};
export type Award = { title: string; member: string; statKey: AwardStatKey; reason: string; source: "ai" | "rule" };
export type AwardView = { title: string; who: string; isMe: boolean; value: string; valueLabel: string; reason: string; source: "ai" | "rule" };
export type CrewAwardsCard = {
  festival: string;
  crewName: string;
  crewSetLine: string | null;
  awards: AwardView[];
  nominees: string[];
  ai: boolean;
  /** Date simulate (DEMO42): cardul poartă „exemplu · date simulate”. */
  demo: boolean;
  nextEdition: string;
  code: string;
};

type WithPayload = CrewMember & { payload: CrewPayload };

const isStatKey = (x: unknown): x is AwardStatKey => typeof x === "string" && (AWARD_STAT_KEYS as readonly string[]).includes(x);

/** Ora „din noapte”: 05:20 vine după 23:00 (orele dinainte de prânz = noaptea de dinainte). */
function nightMinutes(hhmm: string): number {
  const h = Number(hhmm.slice(0, 2));
  return (h < 12 ? h + 24 : h) * 60 + Number(hhmm.slice(3, 5));
}

function lateSetsOf(p: CrewPayload): number {
  let n = 0;
  for (const s of p.sets) {
    const slot = slotById(s.slotId);
    if (slot && Number(localHHMM(new Date(slot.start)).slice(0, 2)) < 12) n++;
  }
  return n;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** null dacă sub 2 membri au Wrapped. Ordinea e stabilă (porecla, apoi „eu”, apoi payload-ul), deci M-id-urile la fel. */
export function toAwardStats(members: CrewMember[]): { stats: AwardStats; byId: Map<string, CrewMember> } | null {
  if (!Array.isArray(members)) return null;
  const withPayload = members
    .filter((m): m is WithPayload => !!m && !!m.payload && Array.isArray(m.payload.sets))
    .sort(
      (a, b) =>
        String(a.nickname).localeCompare(String(b.nickname), "ro") ||
        Number(b.isMe) - Number(a.isMe) ||
        cmp(JSON.stringify(a.payload), JSON.stringify(b.payload)),
    )
    .slice(0, MAX_MEMBERS);
  if (withPayload.length < 2) return null;

  const h = crewHighlights(withPayload);
  const ids = withPayload.map((_, i) => `M${i + 1}`);
  const byId = new Map<string, CrewMember>(withPayload.map((m, i) => [ids[i], m]));

  const out: AwardMemberStats[] = withPayload.map((m, i) => {
    const p = m.payload;
    let companion: AwardMemberStats["companion"] = null;
    withPayload.forEach((o, j) => {
      if (j === i) return;
      const s = sharedWith(p, o.payload);
      if (s.minutes <= 0) return;
      const c = { id: ids[j], minutes: s.minutes, sets: s.slotIds.length };
      // egalitate: mai multe seturi, apoi id-ul mai mic (j crește, deci primul găsit rămâne)
      if (!companion || c.minutes > companion.minutes || (c.minutes === companion.minutes && c.sets > companion.sets)) companion = c;
    });
    const atCrewSet = h.topSet ? p.sets.find((s) => s.slotId === h.topSet!.slotId) : undefined;
    return {
      id: ids[i],
      sets: Math.min(200, p.sets.length),
      minutes: Math.min(120_000, p.sets.reduce((a, s) => a + s.minutes, 0)),
      days: p.daysPresent,
      latestShot: p.latestShot,
      topMosh: p.topMosh,
      persona: p.persona,
      lateSets: Math.min(200, lateSetsOf(p)),
      crewSet: atCrewSet ? atCrewSet.minutes : null,
      companion,
    };
  });

  return {
    stats: {
      crewSize: withPayload.length,
      distinctSets: Math.min(400, h.distinctSets),
      crewSet: h.topSet ? { count: h.topSet.count, of: h.topSet.of } : null,
      members: out,
    },
    byId,
  };
}

/** Valoarea din spatele statKey; null dacă lipsește sau e 0. */
export function statValue(stats: AwardStats, id: string, key: AwardStatKey): number | string | null {
  const m = stats.members.find((x) => x.id === id);
  if (!m) return null;
  const v = key === "companion" ? (m.companion?.minutes ?? null) : m[key];
  if (v === null || v === undefined || v === 0 || v === "") return null;
  return v;
}

/** Valoarea comparabilă (la latestShot, minutele din noapte). */
function rank(stats: AwardStats, id: string, key: AwardStatKey): number | null {
  const v = statValue(stats, id, key);
  if (v === null) return null;
  return typeof v === "string" ? nightMinutes(v) : v;
}

function leaders(stats: AwardStats, key: AwardStatKey): string[] {
  let max = -Infinity;
  for (const m of stats.members) max = Math.max(max, rank(stats, m.id, key) ?? -Infinity);
  if (max === -Infinity) return [];
  return stats.members.filter((m) => rank(stats, m.id, key) === max).map((m) => m.id);
}

const timeToken = (h: string, mm: string) => `t:${Number(h)}:${mm}`;

/** Cifrele permise într-un text de premiu. */
export function allowedNumbers(stats: AwardStats): Set<string> {
  const ok = new Set<string>(["1"]);
  const add = (n: number | null | undefined) => {
    if (typeof n === "number" && Number.isFinite(n)) ok.add(String(n));
  };
  const addMinutes = (m: number | null | undefined) => {
    if (typeof m !== "number") return;
    add(m);
    add(Math.floor(m / 60));
    add(m % 60);
    add(Math.round(m / 60));
  };
  add(stats.crewSize);
  add(stats.distinctSets);
  add(stats.crewSet?.count);
  add(stats.crewSet?.of);
  for (const m of stats.members) {
    add(m.sets);
    add(m.days);
    add(m.topMosh);
    add(m.lateSets);
    add(m.companion?.sets);
    addMinutes(m.minutes);
    addMinutes(m.crewSet);
    addMinutes(m.companion?.minutes);
    if (m.latestShot) ok.add(timeToken(m.latestShot.slice(0, 2), m.latestShot.slice(3, 5)));
  }
  return ok;
}

const MENTION = /\bM(\d{1,2})\b/g;
const TIME = /(\d{1,2})[:.](\d{2})/g;

/** Cifrele dintr-un text: orele ca „t:5:12”, restul ca numere; M-id-urile nu contează. */
export function numberTokens(text: string): string[] {
  const out: string[] = [];
  const rest = text.replace(MENTION, " ").replace(TIME, (_, h: string, mm: string) => {
    out.push(timeToken(h, mm));
    return " ";
  });
  for (const d of rest.match(/\d+/g) ?? []) out.push(String(Number(d)));
  return out;
}

// Aceleași interdicții ca la /api/analyze (publicul include minori), cu granițe de cuvânt care știu diacritice.
const BANNED =
  /(?<![\p{L}\p{N}])(?:alcool\p{L}*|be[țţt]i\p{L}*|beat\p{L}*|b[ăa]ut\p{L}*|bere|beri|vodc\p{L}*|whisky|shot\p{L}*|drog\p{L}*|iarb\p{L}*|fum\p{L}*|[țţt]ig[aă]r\p{L}*|mahmur\p{L}*|gras\p{L}*|urât\p{L}*|minor\p{L}*)(?![\p{L}\p{N}])/iu;

const clean = (s: string) => s.replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

/** Fiecare premiu e verificat separat; cele greșite se aruncă (nu tot răspunsul). */
export function validateAwards(raw: unknown, stats: AwardStats): { awards: Award[]; dropped: number } {
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { awards?: unknown }).awards)) return { awards: [], dropped: 0 };
  const list = (raw as { awards: unknown[] }).awards;
  const sent = new Set(stats.members.map((m) => m.id));
  const allowed = allowedNumbers(stats);
  const leadersOf = new Map(AWARD_STAT_KEYS.map((k) => [k, new Set(leaders(stats, k))]));
  const awards: Award[] = [];
  const seen = new Set<string>();
  const perMember = new Map<string, number>();

  for (const x of list) {
    if (awards.length >= MAX_AWARDS) break;
    if (!x || typeof x !== "object") continue;
    const a = x as Record<string, unknown>;
    if (typeof a.title !== "string" || typeof a.reason !== "string" || typeof a.member !== "string" || typeof a.statKey !== "string") continue;
    const member = a.member;
    const statKey = a.statKey;
    if (!sent.has(member) || !isStatKey(statKey)) continue;
    if (statValue(stats, member, statKey) === null) continue;
    if (!leadersOf.get(statKey)!.has(member)) continue;
    // o singură pereche „Duo” (M1 cu M4 și M4 cu M1 sunt același premiu)
    if (statKey === "companion" && awards.some((x) => x.statKey === "companion")) continue;
    const title = cut(clean(a.title), TITLE_MAX);
    const reason = cut(clean(a.reason), REASON_MAX);
    if (!title) continue;
    const text = `${title} ${reason}`;
    if (/http|@/i.test(text)) continue;
    // doar câștigătorul și perechea lui din date: altfel AI-ul ar lega porecle adevărate prin relații inventate
    const known = new Set([member, stats.members.find((m) => m.id === member)?.companion?.id]);
    if ([...text.matchAll(MENTION)].some((m) => !known.has(`M${Number(m[1])}`) || m[0] !== `M${Number(m[1])}`)) continue;
    if (numberTokens(text).some((t) => !allowed.has(t))) continue;
    if (BANNED.test(text)) continue;
    const k = `${member}|${statKey}`;
    if (seen.has(k)) continue;
    if ((perMember.get(member) ?? 0) >= MAX_PER_MEMBER) continue;
    seen.add(k);
    perMember.set(member, (perMember.get(member) ?? 0) + 1);
    awards.push({ title, member, statKey, reason, source: "ai" });
  }
  return { awards, dropped: list.length - awards.length };
}

const RULE_TEXT: Record<AwardStatKey, [string, string]> = {
  latestShot: ["Închide festivalul", "Ultima poză din toată gașca."],
  topMosh: ["Cel mai tare mosh", "Scorul maxim din gașcă în Mosh Mode."],
  companion: ["Duo-ul festivalului", "Cel mai mult timp împreună la concerte."],
  sets: ["A bifat lineup-ul", "Cele mai multe concerte din gașcă."],
  lateSets: ["Tura de noapte", "Cele mai multe concerte după miezul nopții."],
  days: ["N-a lipsit la apel", "Cele mai multe zile la festival."],
  crewSet: ["Până la ultima piesă", "Cel mai mult timp la setul găștii."],
  minutes: ["Locuiește la scenă", "Cele mai multe minute la concerte."],
};

/** Premiile calculate pe telefon (fallback-ul și completarea listei de la AI). Titluri neutre ca gen, fără cifre. */
export function deterministicAwards(stats: AwardStats): Award[] {
  const out: Award[] = [];
  const count = new Map<string, number>();
  for (const key of AWARD_STAT_KEYS) {
    if (out.length >= MAX_AWARDS) break;
    const tied = leaders(stats, key);
    if (!tied.length) continue;
    // cel cu cele mai puține premii până acum, apoi id-ul mai mic (ordinea din stats)
    const winner = [...tied].sort((a, b) => (count.get(a) ?? 0) - (count.get(b) ?? 0))[0];
    if ((count.get(winner) ?? 0) >= MAX_PER_MEMBER && !PINNED.includes(key)) continue;
    count.set(winner, (count.get(winner) ?? 0) + 1);
    const [title, reason] = RULE_TEXT[key];
    out.push({ title, member: winner, statKey: key, reason, source: "rule" });
  }
  return out;
}

const pairKey = (a: Award) => `${a.member}|${a.statKey}`;

/** AI-ul întâi, apoi premiile fixate (dacă lipsesc), apoi regulile până la MIN_AWARDS. Max MAX_AWARDS. */
export function mergeAwards(ai: Award[], rules: Award[]): Award[] {
  if (!ai.length) return rules.slice(0, MAX_AWARDS);
  const out = ai.slice(0, MAX_AWARDS);
  const perMember = (id: string) => out.filter((a) => a.member === id).length;
  const dropLastNonPinned = (pred: (a: Award) => boolean): boolean => {
    for (let i = out.length - 1; i >= 0; i--) {
      if (!PINNED.includes(out[i].statKey) && pred(out[i])) {
        out.splice(i, 1);
        return true;
      }
    }
    return false;
  };

  for (const r of rules) {
    if (!PINNED.includes(r.statKey) || out.some((a) => a.statKey === r.statKey)) continue;
    if (perMember(r.member) >= MAX_PER_MEMBER && !dropLastNonPinned((a) => a.member === r.member)) continue;
    if (out.length >= MAX_AWARDS && !dropLastNonPinned(() => true)) continue;
    out.push(r);
  }
  for (const r of rules) {
    if (out.length >= MIN_AWARDS) break;
    if (out.some((a) => pairKey(a) === pairKey(r) || a.statKey === r.statKey)) continue;
    if (perMember(r.member) >= MAX_PER_MEMBER) continue;
    out.push(r);
  }
  return out.slice(0, MAX_AWARDS);
}

function valueOf(stats: AwardStats, a: Award): { value: string; valueLabel: string } {
  const v = statValue(stats, a.member, a.statKey);
  const n = typeof v === "number" ? v : 0;
  switch (a.statKey) {
    case "latestShot":
      return { value: String(v ?? ""), valueLabel: "ultima poză" };
    case "topMosh":
      return { value: String(n), valueLabel: "din 100" };
    case "companion":
      return { value: fmtDuration(n), valueLabel: "împreună" };
    case "sets":
      return { value: String(n), valueLabel: n === 1 ? "concert" : "concerte" };
    case "lateSets":
      return { value: String(n), valueLabel: "după miezul nopții" };
    case "days":
      return { value: String(n), valueLabel: n === 1 ? "zi" : "zile" };
    case "crewSet":
      return { value: fmtDuration(n), valueLabel: "la setul găștii" };
    case "minutes":
      return { value: fmtDuration(n), valueLabel: "la concerte" };
  }
}

/** Pune poreclele la loc, pe telefon. Premiile pentru membri necunoscuți (cache vechi) dispar. */
export function applyNames(
  awards: Award[],
  stats: AwardStats,
  byId: Map<string, CrewMember>,
  nameOf: (m: CrewMember) => string = (m) => m.nickname,
): AwardView[] {
  const nameFor = (id: string) => {
    const m = byId.get(id);
    return m ? nameOf(m) : null;
  };
  const restore = (s: string) => s.replace(/\bM(\d{1,2})\b/g, (all, d: string) => nameFor(`M${Number(d)}`) ?? all);
  const out: AwardView[] = [];
  for (const a of awards) {
    const member = byId.get(a.member);
    if (!member || statValue(stats, a.member, a.statKey) === null) continue;
    let who = nameOf(member);
    let isMe = member.isMe;
    if (a.statKey === "companion") {
      const cid = stats.members.find((m) => m.id === a.member)?.companion?.id;
      const other = cid ? byId.get(cid) : undefined;
      if (other) {
        who = `${who} și ${nameOf(other)}`;
        isMe = isMe || other.isMe;
      }
    }
    out.push({ title: restore(a.title), who, isMe, ...valueOf(stats, a), reason: restore(a.reason), source: a.source });
  }
  return out;
}

/** Ceilalți membri fără Wrapped: nominalizați („intră ca să-ți iei premiul”). Max 10. */
export function nominees(members: CrewMember[]): string[] {
  return members.filter((m) => !m.isMe && !m.payload).map((m) => m.nickname).slice(0, 10);
}

/** DEMO42 primește nominalizatul fictiv (doar în secțiunea de premii). Alte crew-uri: neschimbat. */
export function withDemoNominee(code: string, members: CrewMember[]): CrewMember[] {
  if (code !== DEMO_CREW_CODE || members.some((m) => m.nickname === DEMO_NOMINEE)) return members;
  return [...members, { nickname: DEMO_NOMINEE, payload: null, updatedAt: null, isMe: false }];
}

/** djb2, hex: se schimbă când se schimbă cifrele (cineva și-a făcut Wrapped-ul, M-id-urile s-au mutat). */
export function awardsKey(stats: AwardStats): string {
  const s = JSON.stringify(stats);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

// ── Cache local (doar M-id-uri și texte validate) ────────────────────────────────────────────────────

type CacheEntry = { key: string; awards: Award[]; at: number };

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readAll(): Record<string, CacheEntry> {
  try {
    const raw: unknown = JSON.parse(storage()?.getItem(AWARDS_CACHE_KEY) ?? "{}");
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, CacheEntry>) : {};
  } catch {
    return {};
  }
}

const isAward = (x: unknown): x is Award => {
  if (!x || typeof x !== "object") return false;
  const a = x as Record<string, unknown>;
  return (
    typeof a.title === "string" &&
    typeof a.reason === "string" &&
    typeof a.member === "string" &&
    isStatKey(a.statKey) &&
    (a.source === "ai" || a.source === "rule")
  );
};

export function readAwardsCache(code: string, key: string): Award[] | null {
  const e = readAll()[code];
  if (!e || typeof e !== "object" || e.key !== key || !Array.isArray(e.awards)) return null;
  const awards = e.awards.filter(isAward).slice(0, MAX_AWARDS);
  return awards.length === e.awards.length ? awards : null;
}

export function writeAwardsCache(code: string, key: string, awards: Award[]): void {
  try {
    const others = Object.entries(readAll())
      .filter(([c, e]) => c !== code && e && typeof e === "object")
      .sort(([, a], [, b]) => (Number(b.at) || 0) - (Number(a.at) || 0));
    // cel nou primul: la aceeași milisecundă tot el rămâne
    const kept = [[code, { key, awards, at: Date.now() }] as const, ...others].slice(0, 10);
    storage()?.setItem(AWARDS_CACHE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    // mod privat / stocare plină: premiile se refac la următorul tap
  }
}
