// THE DROP (F1): logica pură a drop-ului. Fără React, fără rețea, fără ceas global (primește `now`).
//
// Firul (lib/realtime.ts):
//   - topicul `drop`, evenimentul `drop` (operator → telefoane): { kind: "cue", ... } sau { kind: "summary", ... }.
//     Un singur eveniment pe topic: listen() împarte abonarea per topic+eveniment, iar Supabase dă același canal
//     pentru același topic, deci două evenimente pe un topic ar împărți canalul fără stările lui (vezi realtime.ts).
//   - topicul `drop_res`, evenimentul `drop_result` (telefon → /drop): rezultatul fiecărui telefon, o singură dată.
// Fiecare telefon e judecat față de propriul GO (momentul în care a primit cue-ul + goInMs), deci decalajul de
// 100–400 ms dintre telefoane nu contează. Totul e validat: topicurile sunt publice.

import { cleanNickname } from "@/lib/nickname";
import { windowScore } from "@/lib/mosh/score";
import { DEFAULT_SPONSOR_ID } from "@/lib/sponsor";

// ——— pe fir ———
export type DropCue = {
  id: string;
  goInMs: number;
  windowMs: number;
  sponsorId: string;
  sentAt: number;
  qa?: boolean;
  /** R (sau „N-a plecat”) pe /drop, apoi D: id-ul drop-ului care poate rula încă pe telefoane și pe care acesta îl înlocuiește */
  replaces?: string;
};
export type DropResult = { id: string; deviceId: string; nickname: string; score: number; reactionMs: number | null };
export type DropSummary = {
  id: string;
  sponsorId: string;
  phones: number;
  jumped: number;
  energy: number;
  syncPct: number | null;
  fastest: { nickname: string; ms: number } | null;
  top: { nickname: string; score: number }[];
  /** toate scorurile, descrescător (≤ MAX_SCORES): fiecare telefon își află locul din ele, fără id-uri pe fir */
  scores: number[];
};
export type DropMessage = { kind: "cue"; cue: DropCue } | { kind: "summary"; summary: DropSummary };

// ——— constante ———
export const DROP_GO_IN_MS = 10_000; // D pe /drop: anunț + 3, 2, 1
export const DROP_GO_IN_SHORT_MS = 3000; // tasta 3: doar 3, 2, 1
export const DROP_WINDOW_MS = 10_000; // cât măsurăm după GO
export const COUNT_MS = 3000; // ultimele 3 s: cifrele mari
export const GO_MS = 700; // „SARI!”
export const MIN_GO_IN_MS = 300;
export const MAX_GO_IN_MS = 30_000;
export const MIN_WINDOW_MS = 3000;
export const MAX_WINDOW_MS = 15_000;
export const RESEND_AFTER_MS = 1000; // operatorul retrimite cue-ul O SINGURĂ dată
export const MIN_RESEND_LEFT_MS = 1500;
export const RESULT_JITTER_MS = 3000; // fiecare telefon trimite rezultatul la 0–3 s după final (fără rafală)
export const RESULT_GRACE_MS = 4500; // /drop închide sala la final + 4,5 s (jitter 3 s + livrare)
export const ROOM_WAIT_MS = 9000; // telefonul așteaptă rezultatul sălii până la final + 9 s
export const JOIN_CUTOFF_MS = 2000; // în ultimele 2 s nu mai intră nimeni (n-ar avea ce măsura)
export const RESULT_SHOW_MS = 20_000; // rezultatul se ascunde singur după atât
export const PROBE_MS = 300; // vin eșantioane de mișcare în 300 ms? → telefonul intră singur în drop
export const REACT_SCORE = 60; // reflexul = primul eșantion cu scor ≥ 60
export const EARLY_MS = 300; // săritura cu până la 300 ms înainte de zero se numără (reacție negativă)
export const JUMP_MIN = 30; // vârf ≥ 30 = „a sărit”
export const SYNC_TOL_MS = 400; // sincron = reacții la ±400 ms de mediană
export const MAX_SCORES = 200;
export const MAX_PHONES = 10_000;
export const MAX_COLLECT = 2000; // /drop nu ține mai multe telefoane (topic public: fără inundații)
export const SEEN_MAX = 20;
export const LATE_SLACK_MS = 2500; // un cue ajuns după GO-ul sălii (+ toleranța ceasurilor) e ignorat
export const RESUME_LATE_MS = 3000;
export const DROP_ID_RE = /^[a-z0-9]{4,12}$/;
const SPONSOR_ID_RE = /^[a-z0-9-]{1,24}$/;

// ——— validare ———
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const validId = (x: unknown): x is string => typeof x === "string" && DROP_ID_RE.test(x);
const sponsorIdOf = (x: unknown) => (typeof x === "string" && SPONSOR_ID_RE.test(x) ? x : DEFAULT_SPONSOR_ID);
const nick = (x: unknown) => cleanNickname(String(x ?? ""));
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** goInMs < 300 ms sau fără sentAt → null; goInMs ≤ 30 s; windowMs în 3–15 s; sponsorul doar ca id; qa doar dacă e true;
 *  replaces doar ca id valid, diferit de al lui. */
export function cleanCue(raw: unknown): DropCue | null {
  if (!isObj(raw) || !validId(raw.id)) return null;
  const { goInMs: go, sentAt: sent, windowMs: win } = raw;
  if (!fin(go) || go < MIN_GO_IN_MS || !fin(sent) || sent <= 0) return null;
  return {
    id: raw.id,
    goInMs: Math.min(Math.round(go), MAX_GO_IN_MS),
    windowMs: fin(win) ? clamp(Math.round(win), MIN_WINDOW_MS, MAX_WINDOW_MS) : DROP_WINDOW_MS,
    sponsorId: sponsorIdOf(raw.sponsorId),
    sentAt: Math.round(sent),
    ...(raw.qa === true ? { qa: true } : {}),
    ...(validId(raw.replaces) && raw.replaces !== raw.id ? { replaces: raw.replaces } : {}),
  };
}

/** Ca onScores: porecla curățată (proiector), scorul 0–100, reacția în [−300 ms, 15 s] sau null. */
export function cleanResult(raw: unknown): DropResult | null {
  if (!isObj(raw) || !validId(raw.id)) return null;
  if (typeof raw.deviceId !== "string" || !raw.deviceId || !fin(raw.score)) return null;
  const r = raw.reactionMs;
  return {
    id: raw.id,
    deviceId: raw.deviceId.slice(0, 64),
    nickname: nick(raw.nickname),
    score: clamp(Math.round(raw.score), 0, 100),
    reactionMs: fin(r) ? clamp(Math.round(r), -EARLY_MS, MAX_WINDOW_MS) : null,
  };
}

export function cleanSummary(raw: unknown): DropSummary | null {
  if (!isObj(raw) || !validId(raw.id)) return null;
  const int = (x: unknown, hi: number) => (fin(x) ? clamp(Math.round(x), 0, hi) : 0);
  const phones = int(raw.phones, MAX_PHONES);
  const f = raw.fastest;
  const top = (Array.isArray(raw.top) ? raw.top.slice(0, 3) : [])
    .filter((t): t is Record<string, unknown> => isObj(t) && fin(t.score))
    .map((t) => ({ nickname: nick(t.nickname), score: int(t.score, 100) }));
  const scores = (Array.isArray(raw.scores) ? raw.scores.slice(0, MAX_SCORES) : [])
    .filter(fin)
    .map((s) => clamp(Math.round(s), 0, 100))
    .sort((a, b) => b - a);
  return {
    id: raw.id,
    sponsorId: sponsorIdOf(raw.sponsorId),
    phones,
    jumped: Math.min(int(raw.jumped, MAX_PHONES), phones),
    energy: int(raw.energy, 100),
    syncPct: fin(raw.syncPct) ? clamp(Math.round(raw.syncPct), 0, 100) : null,
    fastest: isObj(f) && fin(f.ms) ? { nickname: nick(f.nickname), ms: clamp(Math.round(f.ms), 0, MAX_WINDOW_MS) } : null,
    top,
    scores,
  };
}

export const cueWire = (c: DropCue) => ({ kind: "cue" as const, ...c });
export const summaryWire = (s: DropSummary) => ({ kind: "summary" as const, ...s });

/** Mesajul de pe topicul `drop`: cue sau rezultatul sălii, validat. Orice altceva → null. */
export function parseDropMessage(raw: unknown): DropMessage | null {
  if (!isObj(raw)) return null;
  if (raw.kind === "cue") {
    const cue = cleanCue(raw);
    return cue ? { kind: "cue", cue } : null;
  }
  if (raw.kind === "summary") {
    const summary = cleanSummary(raw);
    return summary ? { kind: "summary", summary } : null;
  }
  return null;
}

// ——— telefonul ———
/** Timpii sunt pe ceasul telefonului (performance.now()), de la primirea cue-ului. */
export type ActiveDrop = { id: string; sponsorId: string; goAt: number; endAt: number; qa: boolean };
export type DropMemory = { seen: string[]; activeEndAt: number | null };
export const EMPTY_DROP_MEMORY: DropMemory = { seen: [], activeEndAt: null };
export type CueVerdict = "ok" | "seen" | "qa" | "busy" | "late";

/**
 * Id deja văzut (retrimiterea operatorului) → nimic nou, aceeași memorie. Cue de QA pe un telefon normal → ignorat.
 * Alt drop încă în fereastră → ignorat (un al doilea /drop nu poate prelua drop-ul în curs), CU EXCEPȚIA cue-ului care îl
 * numește în `replaces`: operatorul a apăsat R (sau trimiterea i-a dat eroare) și a pornit altul, iar telefoanele încă
 * rulau drop-ul oprit. Ajuns după GO-ul sălii (ceasul de perete, cu toleranță) → ignorat:
 * ex. un mesaj ținut de iOS cât era ecranul blocat și livrat la deblocare.
 */
export function acceptCue(
  mem: DropMemory,
  cue: DropCue,
  now: number,
  wallNow: number,
  qaPhone: boolean,
): { active: ActiveDrop | null; mem: DropMemory; why: CueVerdict } {
  if (mem.seen.includes(cue.id)) return { active: null, mem, why: "seen" };
  if (cue.qa && !qaPhone) return { active: null, mem, why: "qa" };
  // ultimul id acceptat e drop-ul activ: doar cue-urile acceptate intră în `seen`
  const activeId = mem.seen.length ? mem.seen[mem.seen.length - 1] : null;
  const replacesActive = cue.replaces !== undefined && cue.replaces === activeId;
  if (mem.activeEndAt !== null && now < mem.activeEndAt && !replacesActive) return { active: null, mem, why: "busy" };
  if (wallNow - cue.sentAt > cue.goInMs + LATE_SLACK_MS) return { active: null, mem, why: "late" };
  const goAt = now + cue.goInMs;
  const endAt = goAt + cue.windowMs;
  return {
    active: { id: cue.id, sponsorId: cue.sponsorId, goAt, endAt, qa: cue.qa === true },
    mem: { seen: [...mem.seen, cue.id].slice(-SEEN_MAX), activeEndAt: endAt },
    why: "ok",
  };
}

export type DropStage = "announce" | "count" | "go" | "measure" | "wait" | "over";
type Span = Pick<ActiveDrop, "goAt" | "endAt">;

export function dropStage(a: Span, now: number): DropStage {
  if (now < a.goAt - COUNT_MS) return "announce";
  if (now < a.goAt) return "count";
  if (now < a.goAt + GO_MS) return "go";
  if (now < a.endAt) return "measure";
  if (now < a.endAt + ROOM_WAIT_MS) return "wait";
  return "over";
}

/** Cifra de pe ecran: secundele până la GO, apoi secundele rămase din fereastră; altfel 0. */
export function dropCount(a: Span, now: number): number {
  const st = dropStage(a, now);
  if (st === "announce" || st === "count") return Math.ceil((a.goAt - now) / 1000);
  if (st === "measure") return Math.ceil((a.endAt - now) / 1000);
  return 0;
}

export const canJoin = (a: Span, now: number) => now < a.endAt - JOIN_CUTOFF_MS;

/** Scorul unui singur eșantion, pe aceeași scară 0–100 ca Mosh Mode (windowScore). */
export const instantScore = (m: number) => windowScore([m]);

/** Reflexul: primul eșantion cu scor ≥ 60, între GO − 300 ms și final, în ms față de GO (negativ = înainte de zero). */
export function reactionMs(
  samples: readonly { t: number; m: number }[],
  goAt: number,
  endAt: number,
  threshold = REACT_SCORE,
): number | null {
  for (const s of samples) {
    if (s.t < goAt - EARLY_MS || s.t > endAt) continue;
    if (instantScore(s.m) >= threshold) return Math.round(s.t - goAt);
  }
  return null;
}

/** Vârful scorului (netezit, ca pe ecranul din pit) între GO și final; 0 dacă nu e nimic. */
export function peakInWindow(ticks: readonly { t: number; score: number }[], goAt: number, endAt: number): number {
  let best = 0;
  for (const k of ticks) if (k.t >= goAt && k.t <= endAt && k.score > best) best = k.score;
  return best;
}

// ——— sala ———
/** Partea reacțiilor la ±tol de mediană, în procente. Sub 2 reacții → null. */
export function syncScore(reactions: readonly number[], tol = SYNC_TOL_MS): number | null {
  const r = reactions.filter((x) => Number.isFinite(x));
  if (r.length < 2) return null;
  const s = [...r].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const median = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return Math.round((100 * r.filter((x) => Math.abs(x - median) <= tol).length) / r.length);
}

/** Un rezultat per telefon: cel cu scorul cel mai mare (ordinea primei apariții). */
export function dedupeByDevice(results: readonly DropResult[]): DropResult[] {
  const by = new Map<string, DropResult>();
  for (const r of results) {
    const p = by.get(r.deviceId);
    if (!p || r.score > p.score) by.set(r.deviceId, r);
  }
  return [...by.values()];
}

/** Scor descrescător; la egalitate porecla, apoi id-ul (ordine stabilă pe proiector). */
export function rankResults(results: readonly DropResult[]): DropResult[] {
  return [...results].sort((a, b) => b.score - a.score || cmp(a.nickname, b.nickname) || cmp(a.deviceId, b.deviceId));
}

/** Rezultatul sălii pentru drop-ul `id`: doar rezultatele lui, unul per telefon. */
export function summarize(id: string, sponsorId: string, results: readonly DropResult[]): DropSummary {
  const mine = dedupeByDevice(results.filter((r) => r.id === id));
  const phones = mine.length;
  const jumpers = mine.filter((r) => r.score >= JUMP_MIN);
  const reacts = jumpers.map((r) => r.reactionMs).filter((x): x is number => x !== null);
  const fast = jumpers
    .filter((r): r is DropResult & { reactionMs: number } => r.reactionMs !== null && r.reactionMs >= 0)
    .sort((a, b) => a.reactionMs - b.reactionMs || cmp(a.nickname, b.nickname))[0];
  return {
    id,
    sponsorId,
    phones,
    jumped: jumpers.length,
    energy: phones ? Math.round(mine.reduce((s, r) => s + r.score, 0) / phones) : 0,
    syncPct: syncScore(reacts),
    fastest: fast ? { nickname: fast.nickname, ms: fast.reactionMs } : null,
    top: rankResults(mine)
      .slice(0, 3)
      .map((r) => ({ nickname: r.nickname, score: r.score })),
    scores: mine
      .map((r) => r.score)
      .sort((a, b) => b - a)
      .slice(0, MAX_SCORES),
  };
}

/** Locul telefonului după scorul lui (egalitățile împart locul); fără telefoane în sală → null. */
export function placeOf(s: DropSummary, score: number): { place: number; of: number } | null {
  if (s.phones < 1) return null;
  const above = s.scores.filter((x) => x > score).length;
  return { place: Math.min(1 + above, s.phones), of: s.phones };
}

// ——— operatorul (/drop) ———
export type DropCollect = { id: string; results: Record<string, DropResult> };
export const emptyCollect = (id: string): DropCollect => ({ id, results: {} });

/** Alt drop → aceeași referință. Același telefon păstrează scorul mai mare. Cel mult MAX_COLLECT telefoane. */
export function collectResult(c: DropCollect, r: DropResult): DropCollect {
  if (r.id !== c.id) return c;
  const prev = Object.hasOwn(c.results, r.deviceId) ? c.results[r.deviceId] : undefined;
  if (prev ? prev.score >= r.score : Object.keys(c.results).length >= MAX_COLLECT) return c;
  return { id: c.id, results: { ...c.results, [r.deviceId]: r } };
}

/** Retrimiterea: cât mai e până la GO, din momentul în care ajunge; prea puțin → null (nu mai retrimitem). */
export function resendGoInMs(goAt: number, now: number, latencyMs: number): number | null {
  const left = Math.round(goAt - now - Math.max(0, latencyMs));
  return left < MIN_RESEND_LEFT_MS ? null : left;
}

/** 0 … 2999 ms. */
export const resultJitterMs = (rand: number) => clamp(Math.floor(rand * RESULT_JITTER_MS), 0, RESULT_JITTER_MS - 1);

const ID_CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
export function newDropId(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += ID_CHARS[clamp(Math.floor(rand() * ID_CHARS.length), 0, ID_CHARS.length - 1)];
  return s;
}

/** 312 → „0,31 s”. */
export const formatReaction = (ms: number) => `${(ms / 1000).toFixed(2).replace(".", ",")} s`;

/** Ce ține /drop în sessionStorage ca să supraviețuiască unei reîncărcări în mijlocul drop-ului (ceasul de perete). */
export type SavedRun = { v: 1; cue: DropCue; goAtWall: number; endAtWall: number; finalizeAtWall: number; results: DropResult[] };

export function savedRun(cue: DropCue, goAtWall: number, results: readonly DropResult[]): SavedRun {
  const endAtWall = goAtWall + cue.windowMs;
  return { v: 1, cue, goAtWall, endAtWall, finalizeAtWall: endAtWall + RESULT_GRACE_MS, results: [...results] };
}

export type ResumedRun = { cue: DropCue; goInMs: number; endInMs: number; finalizeInMs: number; results: DropResult[] };

/** Drop-ul salvat, cu timpii rămași față de `wallNow`; stricat sau terminat demult → null. */
export function resumeRun(raw: unknown, wallNow: number): ResumedRun | null {
  let o: unknown = raw;
  if (typeof raw === "string") {
    try {
      o = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isObj(o) || o.v !== 1) return null;
  const cue = cleanCue(o.cue);
  const { goAtWall: go, endAtWall: end, finalizeAtWall: fz } = o;
  if (!cue || !fin(go) || !fin(end) || !fin(fz) || !(go <= end && end <= fz)) return null;
  if (wallNow > fz + RESUME_LATE_MS || go - wallNow > MAX_GO_IN_MS + 1000) return null;
  const results = (Array.isArray(o.results) ? o.results.slice(0, MAX_COLLECT) : [])
    .map(cleanResult)
    .filter((r): r is DropResult => r !== null && r.id === cue.id);
  return { cue, goInMs: go - wallNow, endInMs: end - wallNow, finalizeInMs: Math.max(0, fz - wallNow), results };
}
