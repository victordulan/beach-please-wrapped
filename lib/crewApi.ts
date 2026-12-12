// Crew: clientul pentru funcțiile RPC din supabase/crew.sql. Nu aruncă niciodată spre UI: întoarce un status.
// „not_ready” = Supabase lipsește sau SQL-ul n-a fost rulat încă → UI-ul spune „Crew-urile pornesc în curând”.
import {
  crewPayloadFromStats,
  cleanCrewName,
  type CrewData,
  type CrewMember,
  type CrewPayload,
  DEMO_CREW_CODE,
  forgetCrew,
  isCrewCode,
  isMyCrew,
  isNewCrew,
  myCrews,
  normalizeCrewCode,
  parseCrewPayload,
  rememberCrew,
} from "@/lib/crew";
import { ledgerCrew } from "@/lib/ledger";
import { cleanNickname } from "@/lib/nickname";
import { supabase } from "@/lib/supabase";
import type { PersonaId, WrappedStats } from "@/lib/types";

export type CrewFail = "not_ready" | "not_found" | "full" | "invalid" | "error";
export type CrewResult<T> = { status: "ok"; data: T } | { status: CrewFail };
export type { CrewData };

export type RpcError = { code?: string; message?: string } | null;
/** Doar ce folosim din clientul Supabase (în teste: un client fals). */
export type RpcClient = {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: RpcError }>;
};

// Funcția/tabelul lipsesc din schemă (SQL-ul nu e rulat) sau cache-ul de schemă încă se încarcă.
const NOT_READY = new Set(["PGRST202", "PGRST205", "PGRST002", "42883", "42P01"]);

export function classifyRpcError(e: unknown): CrewFail {
  const err = (e && typeof e === "object" ? e : {}) as { code?: unknown; message?: unknown };
  const code = typeof err.code === "string" ? err.code : "";
  const msg = typeof err.message === "string" ? err.message : "";
  if (NOT_READY.has(code) || /could not find the function/i.test(msg)) return "not_ready";
  if (code === "CRW04") return "not_found";
  if (code === "CRW09") return "full";
  if (code === "CRW00") return "invalid";
  return "error";
}

const TIMEOUT = Symbol("timeout");

export function makeCrewApi(client: RpcClient | null, device: () => string, timeoutMs = 10_000) {
  async function call(fn: string, args: Record<string, unknown>): Promise<{ ok: true; data: unknown } | { ok: false; fail: CrewFail }> {
    if (!client) return { ok: false, fail: "not_ready" };
    ledgerCrew(fn, args); // F11: lista locală «Ce a plecat», mascată; nu aruncă
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const r = await Promise.race([
        Promise.resolve(client.rpc(fn, args)),
        new Promise<typeof TIMEOUT>((res) => {
          timer = setTimeout(() => res(TIMEOUT), timeoutMs);
        }),
      ]);
      if (r === TIMEOUT) return { ok: false, fail: "error" };
      if (r.error) return { ok: false, fail: classifyRpcError(r.error) };
      return { ok: true, data: r.data };
    } catch (e) {
      return { ok: false, fail: classifyRpcError(e) };
    } finally {
      clearTimeout(timer);
    }
  }

  async function createCrew(name?: string | null): Promise<CrewResult<string>> {
    const r = await call("crew_create", { p_name: cleanCrewName(name) });
    if (!r.ok) return { status: r.fail };
    const code = typeof r.data === "string" ? normalizeCrewCode(r.data) : "";
    return isCrewCode(code) && code !== DEMO_CREW_CODE ? { status: "ok", data: code } : { status: "error" };
  }

  async function getCrew(raw: string): Promise<CrewResult<CrewData>> {
    if (!client) return { status: "not_ready" };
    const code = normalizeCrewCode(raw);
    if (!isCrewCode(code) || code === DEMO_CREW_CODE) return { status: "not_found" };
    const [info, rows] = await Promise.all([
      call("crew_info", { p_code: code }),
      call("crew_get", { p_code: code, p_device: device() }),
    ]);
    if (!info.ok) return { status: info.fail };
    if (!rows.ok) return { status: rows.fail };
    const head = Array.isArray(info.data) ? (info.data[0] as Record<string, unknown> | undefined) : undefined;
    if (!head) return { status: "not_found" }; // nu există sau a expirat
    const members: CrewMember[] = (Array.isArray(rows.data) ? rows.data : [])
      .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
      .map((x) => ({
        nickname: cleanNickname(typeof x.nickname === "string" ? x.nickname : ""),
        payload: parseCrewPayload(x.payload),
        updatedAt: typeof x.updated_at === "string" ? x.updated_at : null,
        isMe: x.is_me === true,
      }));
    return {
      status: "ok",
      data: {
        code,
        name: cleanCrewName(head.name),
        expiresAt: typeof head.expires_at === "string" ? head.expires_at : null,
        members,
        memberCount: Math.max(members.length, Math.round(Number(head.members) || 0)),
      },
    };
  }

  /** Intră în crew sau își actualizează porecla/payload-ul. Fără Wrapped încă → payload {}. */
  async function joinCrew(raw: string, nickname: string, payload: CrewPayload | null): Promise<CrewResult<null>> {
    const code = normalizeCrewCode(raw);
    if (code === DEMO_CREW_CODE || !isCrewCode(code)) return { status: client ? "invalid" : "not_ready" };
    const r = await call("crew_join", {
      p_code: code,
      p_device: device(),
      p_nick: cleanNickname(nickname),
      p_payload: payload ?? {},
    });
    return r.ok ? { status: "ok", data: null } : { status: r.fail };
  }

  /** Ieși din crew: șterge rândul tău de pe server. */
  async function leaveCrew(raw: string): Promise<CrewResult<null>> {
    const code = normalizeCrewCode(raw);
    const r = await call("crew_leave", { p_code: code, p_device: device() });
    return r.ok ? { status: "ok", data: null } : { status: r.fail };
  }

  /**
   * Curăță bpw.crews: uită crew-urile pe care crew_info nu le mai găsește (expirate sau șterse).
   * O eroare de rețea nu uită nimic. true = lista s-a schimbat (recitește myCrews()).
   */
  async function pruneCrews(): Promise<boolean> {
    if (!client) return false;
    const gone = await Promise.all(
      myCrews().map(async ({ code }) => {
        const r = await call("crew_info", { p_code: code });
        return r.ok && Array.isArray(r.data) && r.data.length === 0 ? code : null;
      }),
    );
    let changed = false;
    for (const code of gone) {
      if (!code) continue;
      forgetCrew(code);
      changed = true;
    }
    return changed;
  }

  return { createCrew, getCrew, joinCrew, leaveCrew, pruneCrews };
}

export const crewApi = makeCrewApi(supabase as unknown as RpcClient | null, () => crewKey());
export const { createCrew, getCrew, joinCrew, leaveCrew, pruneCrews } = crewApi;

// ── Starea locală: cheia crew-ului, payload-ul meu, porecla, crew-ul în așteptare ────────────────────
/** Cheia crew-ului: aleatorie, doar pentru RPC-urile crew (serverul ține doar sha256-ul ei). Nu apare în niciun URL. */
export const CREW_KEY = "bpw.crewKey";
export const CREW_PAYLOAD_KEY = "bpw.crewPayload";
export const PENDING_CREW_KEY = "bpw.pendingCrew";
export const NICKNAME_KEY = "bpw.nickname"; // aceeași poreclă ca în Mosh Mode

function store(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function get(key: string): string | null {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function set(key: string, value: string | null): void {
  try {
    if (value === null) store()?.removeItem(key);
    else store()?.setItem(key, value);
  } catch {
    // mod privat / stocare plină: nu stricăm fluxul
  }
}

// Separată de deviceId() (lib/events.ts), care apare în link-urile de invitație (?ref=) și ar permite cuiva
// să scrie în locul tău în crew. 24 de caractere din 32 (fără bias: 256 % 32 = 0) ≈ 120 de biți.
const KEY_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";
const KEY_RE = /^[a-z0-9]{16,64}$/;
let sessionKey: string | null = null; // fără localStorage (mod privat): o cheie doar pentru sesiunea asta

function newKey(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis.crypto?.getRandomValues === "function") globalThis.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256); // browsere foarte vechi
  return Array.from(bytes, (b) => KEY_ALPHABET[b % 32]).join("");
}

export function crewKey(): string {
  const saved = get(CREW_KEY);
  if (saved && KEY_RE.test(saved)) return saved;
  if (!store()) return (sessionKey ??= newKey());
  const k = newKey();
  set(CREW_KEY, k);
  return get(CREW_KEY) === k ? k : (sessionKey ??= k);
}

/** Payload-ul meu (din ultimul Wrapped). demo = făcut din Wrapped-ul demo, nu din pozele mele. */
export function loadMyPayload(): { payload: CrewPayload; demo: boolean } | null {
  try {
    const raw = JSON.parse(get(CREW_PAYLOAD_KEY) ?? "null") as unknown;
    const payload = parseCrewPayload(raw);
    if (!payload) return null;
    return { payload, demo: (raw as { demo?: unknown }).demo === true };
  } catch {
    return null;
  }
}

function saveMyPayload(payload: CrewPayload, demo: boolean): void {
  set(CREW_PAYLOAD_KEY, JSON.stringify(demo ? { ...payload, demo: true } : payload));
}

/** Ce poate pleca spre un crew real: doar payload-ul din Wrapped-ul meu real. Demo sau nimic → null. */
export function realPayload(): CrewPayload | null {
  const m = loadMyPayload();
  return m && !m.demo ? m.payload : null;
}

export const loadNickname = () => get(NICKNAME_KEY) ?? "";
export const saveNickname = (n: string) => set(NICKNAME_KEY, cleanNickname(n));

/** Crew-ul pentru care omul s-a dus să-și facă Wrapped-ul (după acord, de pe pagina crew-ului). */
export const setPendingCrew = (code: string) => set(PENDING_CREW_KEY, normalizeCrewCode(code));
const pendingCrew = () => normalizeCrewCode(get(PENDING_CREW_KEY) ?? "");

type JoinFn = (code: string, nickname: string, payload: CrewPayload | null) => Promise<CrewResult<null>>;

/**
 * Apelat de /wrapped după ce story-ul e gata. Salvează payload-ul local și intră în fundal în crew-uri.
 * - Demo: se salvează cu {demo: true}, doar dacă nu există deja un payload real, și NU pleacă nicăieri.
 *   Un Wrapped real de mai târziu îl suprascrie.
 * - Real: intră în crew-urile acceptate pe ecranul de intrare din /crew/CODE (lista bpw.crews sau
 *   bpw.pendingCrew). ?crew=CODE din URL fără acord nu face nimic.
 */
export function crewAfterWrapped(
  stats: WrappedStats,
  persona: PersonaId | null,
  opts: { demo?: boolean } = {},
  join: JoinFn = joinCrew,
): void {
  try {
    const demo = opts.demo === true;
    const existing = loadMyPayload();
    if (!(demo && existing && !existing.demo)) saveMyPayload(crewPayloadFromStats(stats, persona), demo);
    if (demo) return; // datele demo nu ajung niciodată într-un crew real
    const payload = realPayload();
    if (!payload) return;

    // ?crew=CODE (de pe butonul „Fă-ți Wrapped-ul”) a pus deja codul în bpw.pendingCrew, după acord.
    // Un cod doar în URL, fără acord, nu intră în listă.
    const pending = pendingCrew();
    // un crew creat de mine, dar fără acord dat (n-am intrat), nu primește nimic
    const targets = new Set<string>(myCrews().map((c) => c.code).filter((c) => !isNewCrew(c)));
    if (pending) targets.add(pending);

    const nick = loadNickname();
    for (const code of targets) {
      if (code === DEMO_CREW_CODE || !isCrewCode(code)) continue;
      void join(code, nick, payload).then((r) => {
        if (r.status === "ok") {
          if (!isMyCrew(code) || isNewCrew(code)) rememberCrew(code, null);
          if (code === pending) setPendingCrewNull();
        } else if (r.status === "not_found") {
          forgetCrew(code);
          if (code === pending) setPendingCrewNull();
        }
      });
    }
  } catch {
    // Crew e un extra: nu strică niciodată Wrapped-ul
  }
}

const setPendingCrewNull = () => set(PENDING_CREW_KEY, null);

/** „Ieși din crew”: șterge rândul de pe server, apoi crew-ul din lista locală și din așteptare (acordul retras). */
export async function leaveAndForget(
  code: string,
  leave: (code: string) => Promise<CrewResult<null>> = leaveCrew,
): Promise<CrewResult<null>> {
  const r = await leave(code);
  if (r.status === "ok" || r.status === "not_found") {
    const c = normalizeCrewCode(code);
    forgetCrew(c);
    if (pendingCrew() === c) setPendingCrewNull();
    return { status: "ok", data: null };
  }
  return r;
}
