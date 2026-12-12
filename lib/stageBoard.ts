// #29: clasamentul și recordul serii de pe /stage trec de un reload (reload-ul e ocolirea pentru bug-ul de la tasta B
// și se mai poate întâmpla din greșeală în pitch). Se țin în localStorage-ul laptopului, sub cheia nopții curente.
// Pur: storage-ul și ceasul vin ca parametri, ca să se poată testa. Nu aruncă niciodată (Safari privat, cotă plină).
import { cleanNickname } from "@/lib/nickname";
import type { NowPlaying } from "@/lib/types";

export type StageLeader = { deviceId: string; nickname: string; best: number; song: NowPlaying | null };
/** hidden = id-urile scoase de operator („ascunde”): rămân scoase toată noaptea, și după reload sau reset. */
export type StageBoard = { leaders: StageLeader[]; record: number; hidden: string[] };
export type BoardStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** Noaptea se termină la 08:00, ca ziua de festival (12:00 → 08:00): un scor de la 03:00 ține de seara dinainte. */
export const NIGHT_ENDS_AT_HOUR = 8;
export const STAGE_BOARD_PREFIX = "bpw.stage.board.";
/** Câți lideri păstrăm: pe ecran sunt 5, restul acoperă porecle ascunse de operator. */
export const STAGE_BOARD_KEEP = 20;
const HIDDEN_KEEP = 200;
const VERSION = 1;

const pad = (n: number) => String(n).padStart(2, "0");

/** „2026-12-12”: data locală a laptopului, cu 00:00–07:59 trecute la seara dinainte. */
export function nightKey(now: Date | number): string {
  const d = new Date(typeof now === "number" ? now : now.getTime());
  d.setHours(d.getHours() - NIGHT_ENDS_AT_HOUR);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const boardKey = (night: string) => `${STAGE_BOARD_PREFIX}${night}`;

/** localStorage-ul browserului, sau null (server, iframe izolat, stocare blocată). */
export function browserStorage(): BoardStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export const emptyBoard = (): StageBoard => ({ leaders: [], record: 0, hidden: [] });

/** „Reset top”: topul și recordul se golesc, ascunșii rămân (o poreclă scoasă nu revine pe proiector). */
export const resetBoard = (b: StageBoard): StageBoard => ({ leaders: [], record: 0, hidden: [...b.hidden] });

/** Cei mai buni n, descrescător; la egalitate rămâne ordinea în care au venit (sort stabil). */
export function topLeaders(leaders: Iterable<StageLeader>, n = 5): StageLeader[] {
  return [...leaders].sort((a, b) => b.best - a.best).slice(0, n);
}

const score = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : null;
};

function song(v: unknown): NowPlaying | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.title !== "string" || !s.title || typeof s.artist !== "string") return null;
  const at = Number(s.startedAt);
  return { artist: s.artist.slice(0, 80), title: s.title.slice(0, 80), startedAt: Number.isFinite(at) ? at : 0 };
}

function leader(v: unknown): StageLeader | null {
  if (!v || typeof v !== "object") return null;
  const l = v as Record<string, unknown>;
  const best = score(l.best);
  if (typeof l.deviceId !== "string" || !l.deviceId || best === null) return null;
  return { deviceId: l.deviceId.slice(0, 64), nickname: cleanNickname(String(l.nickname ?? "")), best, song: song(l.song) };
}

function parse(raw: string | null, night: string): StageBoard {
  if (!raw) return emptyBoard();
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return emptyBoard();
  }
  if (!o || typeof o !== "object" || Array.isArray(o)) return emptyBoard();
  const b = o as Record<string, unknown>;
  if (b.v !== VERSION || b.night !== night || !Array.isArray(b.leaders)) return emptyBoard();
  const hidden = [...new Set((Array.isArray(b.hidden) ? b.hidden : []).filter((h): h is string => typeof h === "string" && !!h).map((h) => h.slice(0, 64)))].slice(0, HIDDEN_KEEP);
  const byId = new Map<string, StageLeader>();
  for (const x of b.leaders) {
    const l = leader(x);
    if (!l || hidden.includes(l.deviceId)) continue;
    const prev = byId.get(l.deviceId);
    if (!prev || l.best > prev.best) byId.set(l.deviceId, l);
  }
  return { leaders: topLeaders(byId.values(), STAGE_BOARD_KEEP), record: score(b.record) ?? 0, hidden };
}

/** Tabla nopții curente; goală dacă lipsește, e stricată, e din altă noapte sau storage-ul nu merge. */
export function loadBoard(storage: BoardStorage | null, now: Date | number): StageBoard {
  if (!storage) return emptyBoard();
  const night = nightKey(now);
  try {
    return parse(storage.getItem(boardKey(night)), night);
  } catch {
    return emptyBoard();
  }
}

/** Scrie tabla sub cheia nopții curente și șterge cheile nopților vechi. Tabla goală = cheia dispare. false = n-a mers. */
export function saveBoard(storage: BoardStorage | null, board: StageBoard, now: Date | number): boolean {
  if (!storage) return false;
  const night = nightKey(now);
  const key = boardKey(night);
  try {
    // întâi curățenia: cu cota plină, nopțile vechi fac loc celei de azi
    const old: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k && k.startsWith(STAGE_BOARD_PREFIX) && k !== key) old.push(k);
    }
    for (const k of old) storage.removeItem(k);
  } catch {
    /* curățenia e opțională */
  }
  try {
    const leaders = topLeaders(board.leaders, STAGE_BOARD_KEEP);
    const hidden = board.hidden.slice(-HIDDEN_KEEP);
    if (!leaders.length && !board.record && !hidden.length) {
      storage.removeItem(key);
      return true;
    }
    storage.setItem(key, JSON.stringify({ v: VERSION, night, leaders, record: board.record, hidden }));
    return true;
  } catch {
    return false;
  }
}
