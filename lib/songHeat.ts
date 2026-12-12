// F4 Song Heat, partea de pe telefon: reacția reală din pit, piesă cu piesă, pentru /label (casele de discuri).
// Un singur cârlig, în publishScore() din lib/realtime.ts: observeScore(scor). De acolo, totul e aici:
//   - la primul scor ne legăm, leneș, de onNowPlaying: abonarea comună a paginii (fără canal nou, fără mesaje noi);
//   - pe piesă adunăm vârful, media ponderată cu timpul, câte scoruri și câte secunde (pauzele peste GAP_MS nu intră);
//   - un rând anonim pleacă: la schimbarea piesei, la „Oprește”, când piesa nu mai e retrimisă (STALE_SONG_MS),
//     după IDLE_MS fără scoruri (a ieșit din pit) și, best effort, când pagina se ascunde. O piesă sub MIN_SONG_MS nu pleacă;
//   - fiecare rând așteaptă 0–2 s (toată sala schimbă piesa deodată), unul singur în zbor, coadă mică;
//   - telefonul apare doar ca sha256('song_heat:' + id). Fără sha256, fără Supabase sau fără SQL nu pleacă nimic;
//   - funcția lipsă (supabase/song_heat.sql nerulat): un singur RPC eșuat, apoi Song Heat tace până la reîncărcare.
// Nimic de aici nu aruncă și nu întârzie scorul spre ecranul mare. Rândurile din modul test (?qa) au qa = true.
import { deviceId, isQA } from "@/lib/events";
import { record } from "@/lib/ledger";
import { onNowPlaying } from "@/lib/realtime";
import { supabase } from "@/lib/supabase";
import type { NowPlaying } from "@/lib/types";

export const MIN_SONG_MS = 5_000;
/** Telefonul trimite scorul la 1–5 s (lib/mosh/throttle.ts: la schimbare sau semn de viață); peste atât e o pauză. */
export const GAP_MS = 6_500;
export const IDLE_MS = 15_000;
/** /stage retrimite piesa la 15 s: trei ratate = ecranul mare e închis, piesa nu mai e sigură. */
export const STALE_SONG_MS = 45_000;
export const JITTER_MS = 2_000;
export const MAX_QUEUE = 20;
/** Eșecuri de rețea la rând după care Song Heat se oprește pe pagina asta. */
export const MAX_FAILS = 3;
export const RPC_TIMEOUT_MS = 6_000;
const PART_MAX = 80;
const HEX64 = /^[0-9a-f]{64}$/;

/** Un rând anonim: o piesă, de pe un telefon. Fără id, poreclă sau crew (id-ul se adaugă ca hash la trimitere). */
export type HeatRow = {
  song: string;
  artist: string;
  title: string;
  peak: number;
  mean: number;
  samples: number;
  seconds: number;
  qa: boolean;
};
/** ok = salvat; refused = serverul l-a refuzat (invalid sau peste limită); disable = funcția lipsește; fail = rețea. */
export type SendResult = "ok" | "refused" | "disable" | "fail";
type SetTimer = (fn: () => void, ms: number) => unknown;

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* Song Heat e un extra: nu strică niciodată pit-ul */
  }
};

/** Cel mult 80 de caractere (puncte de cod, fără surogați rupți). */
const clip = (s: string) => Array.from(s).slice(0, PART_MAX).join("").trim();

function keyPart(s: unknown): string {
  const t = String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // fără diacritice: „Țară” și „Tara” sunt aceeași piesă
    .toLowerCase()
    .replace(/\|/g, " ") // „|” desparte artistul de titlu
    .replace(/\s+/g, " ")
    .trim();
  return clip(t);
}

/** Cheia piesei: „artist|titlu”, normalizat. Fără titlu → null (nu cântă nimic). */
export function songKey(artist: string, title: string): string | null {
  const t = keyPart(title);
  return t ? `${keyPart(artist)}|${t}` : null;
}

// ── acumulatorul pe piesă ────────────────────────────────────────────────────────────────────────────
export type TrackerDeps = {
  emit: (row: HeatRow) => void;
  qa: () => boolean;
  setTimer: SetTimer;
  clearTimer: (h: unknown) => void;
  /** A ieșit din pit (IDLE_MS fără scoruri): rândul a plecat deja. */
  onIdle?: () => void;
  now?: () => number;
};

type Acc = {
  key: string;
  artist: string;
  title: string;
  seenAt: number; // ultima oară când a venit piesa de la /stage
  ms: number; // timpul măsurat, fără pauze
  weighted: number; // Σ scor × ms
  samples: number;
  peak: number;
  lastAt: number | null;
  lastScore: number;
  dirty: boolean; // scoruri noi de la ultimul rând trimis
};

export type SongTracker = {
  onSong(p: NowPlaying | null, at: number): void;
  observe(score: number, at: number): void;
  /** Pagina se ascunde: trimite ce are, fără să golească (serverul păstrează rândul cel mai lung). */
  checkpoint(at: number): void;
  dispose(): void;
};

/**
 * Pur (ceasul și timer-ele vin din deps). Fiecare scor ține până la următorul, cât timp pauza e ≤ GAP_MS:
 * media e ponderată cu timpul, iar un scor trimis rar (telefon nemișcat, la 5 s) nu cântărește cât 5 scoruri.
 * Rândurile sunt cumulative pe piesă: un checkpoint, apoi rândul final cu tot ce s-a adunat.
 */
export function createSongTracker(d: TrackerDeps): SongTracker {
  const now = d.now ?? (() => Date.now());
  let cur: Acc | null = null;
  let lastObs = 0;
  let idle: unknown = null;
  let dead = false;

  function snapshot(a: Acc, at: number): HeatRow | null {
    let ms = a.ms;
    let w = a.weighted;
    if (a.lastAt !== null) {
      const gap = at - a.lastAt;
      if (gap > 0 && gap <= GAP_MS) {
        ms += gap;
        w += gap * a.lastScore;
      }
    }
    if (ms < MIN_SONG_MS) return null;
    let qa = false;
    try {
      qa = d.qa() === true;
    } catch {
      qa = false;
    }
    return { song: a.key, artist: a.artist, title: a.title, peak: a.peak, mean: Math.round(w / ms), samples: a.samples, seconds: Math.round(ms / 1000), qa };
  }

  function send(a: Acc, at: number) {
    if (!a.dirty) return;
    const r = snapshot(a, at);
    if (!r) return;
    a.dirty = false;
    safe(() => d.emit(r));
  }

  function close(at: number) {
    const a = cur;
    cur = null;
    if (a) send(a, at);
  }

  function armIdle(ms: number) {
    if (idle !== null || dead) return;
    idle = d.setTimer(onIdleTimer, ms);
  }

  function onIdleTimer() {
    idle = null;
    if (dead) return;
    const t = now();
    const left = lastObs + IDLE_MS - t;
    if (left > 0) return armIdle(left); // au mai venit scoruri: așteptăm doar cât a rămas
    safe(() => close(t)); // după IDLE_MS nu mai știm piesa (ne dezabonăm), deci o uităm
    safe(() => d.onIdle?.());
  }

  return {
    onSong(p, at) {
      if (dead) return;
      safe(() => {
        const key = p && typeof p.title === "string" ? songKey(p.artist ?? "", p.title) : null;
        if (cur && key !== null && key === cur.key) {
          cur.seenAt = at; // aceeași piesă, retrimisă de /stage: rândul continuă
          return;
        }
        close(at);
        if (!p || key === null) return;
        cur = {
          key,
          artist: clip(String(p.artist ?? "").trim()),
          title: clip(p.title.trim()),
          seenAt: at,
          ms: 0,
          weighted: 0,
          samples: 0,
          peak: 0,
          lastAt: null,
          lastScore: 0,
          dirty: false,
        };
      });
    },
    observe(score, at) {
      if (dead) return;
      safe(() => {
        if (typeof score !== "number" || !Number.isFinite(score) || !Number.isFinite(at)) return;
        const s = Math.max(0, Math.min(100, Math.round(score)));
        lastObs = at;
        armIdle(IDLE_MS);
        const a = cur;
        if (!a) return; // nu cântă nimic (sau nu știm încă ce): scorul nu se adună nicăieri
        if (at - a.seenAt > STALE_SONG_MS) {
          cur = null;
          send(a, a.seenAt + STALE_SONG_MS);
          return;
        }
        if (a.lastAt !== null) {
          const gap = at - a.lastAt;
          if (gap > 0 && gap <= GAP_MS) {
            a.ms += gap;
            a.weighted += gap * a.lastScore;
          }
        }
        a.lastAt = at;
        a.lastScore = s;
        a.samples += 1;
        a.peak = Math.max(a.peak, s);
        a.dirty = true;
      });
    },
    checkpoint(at) {
      if (dead) return;
      safe(() => {
        if (cur) send(cur, at);
      });
    },
    dispose() {
      dead = true;
      cur = null;
      const h = idle;
      idle = null;
      if (h !== null) safe(() => d.clearTimer(h));
    },
  };
}

// ── coada: jitter 0–2 s, una în zbor, se oprește singură ───────────────────────────────────────────────
export type SenderDeps = {
  send: (row: HeatRow) => Promise<SendResult>;
  setTimer: SetTimer;
  random?: () => number;
  /** Song Heat s-a oprit (funcția lipsește sau MAX_FAILS eșecuri la rând). */
  onDisable?: () => void;
  maxQueue?: number;
};

export type HeatSender = { push(row: HeatRow): void; size(): number; disabled(): boolean };

export function createHeatSender(d: SenderDeps): HeatSender {
  const queue: HeatRow[] = [];
  const max = Math.max(1, d.maxQueue ?? MAX_QUEUE);
  let busy = false; // un timer de jitter sau o cerere în zbor
  let off = false;
  let fails = 0;

  function stop() {
    off = true;
    queue.length = 0;
    safe(() => d.onDisable?.());
  }

  function pump() {
    if (busy || off || queue.length === 0) return;
    busy = true;
    let r = 0;
    try {
      r = Number((d.random ?? Math.random)());
    } catch {
      r = 0;
    }
    const wait = Number.isFinite(r) ? Math.min(1, Math.max(0, r)) * JITTER_MS : 0;
    try {
      d.setTimer(() => void fire(), wait);
    } catch {
      busy = false;
    }
  }

  async function fire() {
    const row = queue.shift();
    if (!row || off) {
      busy = false;
      return;
    }
    let r: SendResult;
    try {
      r = await d.send(row);
    } catch {
      r = "fail";
    }
    if (r === "disable") stop();
    else if (r === "fail") {
      fails += 1;
      if (fails >= MAX_FAILS) stop();
    } else fails = 0;
    busy = false;
    pump();
  }

  return {
    push(row) {
      try {
        if (off || !row || typeof row !== "object") return;
        queue.push(row);
        while (queue.length > max) queue.shift(); // pleacă cele mai vechi
        pump();
      } catch {
        /* nimic */
      }
    },
    size: () => queue.length,
    disabled: () => off,
  };
}

// ── RPC-ul song_heat_add (supabase/song_heat.sql) ────────────────────────────────────────────────────
type RpcAnswer = { data: unknown; error: unknown; status?: number };
/** Doar ce folosim din clientul Supabase (în teste: un client fals). */
export type HeatRpcClient = { rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<RpcAnswer> };

// Funcția sau tabelul lipsesc (SQL-ul nerulat) ori lipsește dreptul de execuție: nu are rost să mai încercăm.
// PGRST002 (cache-ul de schemă se reîncarcă) e trecător: rămâne „fail”.
const MISSING = new Set(["PGRST202", "PGRST205", "42883", "42P01", "42501"]);

export function isMissingRpc(err: unknown, status?: number): boolean {
  if (status === 404 || status === 401 || status === 403) return true;
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const msg = typeof e.message === "string" ? e.message : "";
  return MISSING.has(code) || /could not find the function|permission denied/i.test(msg);
}

/** Exact argumentele funcției SQL. `device` e deja hash-ul (64 hex), niciodată id-ul în clar. */
export function heatArgs(row: HeatRow, device: string): Record<string, unknown> {
  return {
    p_device: device,
    p_song: row.song,
    p_artist: row.artist,
    p_title: row.title,
    p_peak: row.peak,
    p_mean: row.mean,
    p_samples: row.samples,
    p_seconds: row.seconds,
    p_qa: row.qa,
  };
}

const TIMEOUT = Symbol("timeout");

export function makeHeatRpc(client: HeatRpcClient | null, hash: () => Promise<string | null>, timeoutMs = RPC_TIMEOUT_MS) {
  return async (row: HeatRow): Promise<SendResult> => {
    if (!client) return "disable";
    let device: string | null = null;
    try {
      device = await hash();
    } catch {
      device = null;
    }
    if (typeof device !== "string" || !HEX64.test(device)) return "disable"; // fără sha256 nu pleacă nimic
    const args = heatArgs(row, device);
    // F11: lista locală «Ce a plecat», mascată (p_device → ‹id aleator›); nu aruncă
    record({ dest: "supabase", kind: "mosh", label: "Reacția pe piesă (vârf, medie, secunde), anonimă", payload: args, coalesce: true });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const r = await Promise.race([
        Promise.resolve().then(() => client.rpc("song_heat_add", args)),
        new Promise<typeof TIMEOUT>((res) => {
          timer = setTimeout(() => res(TIMEOUT), timeoutMs);
        }),
      ]);
      if (r === TIMEOUT) return "fail";
      if (r.error) return isMissingRpc(r.error, r.status) ? "disable" : "fail";
      return r.data === true ? "ok" : "refused";
    } catch {
      return "fail";
    } finally {
      clearTimeout(timer);
    }
  };
}

/** sha256('song_heat:' + id), în hex. Prefixul îl face diferit de hash-ul din crew (crew_members). null fără sha256. */
export async function deviceHash(id: string): Promise<string | null> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle || !id) return null;
    const d = await subtle.digest("SHA-256", new TextEncoder().encode(`song_heat:${id}`));
    return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return null;
  }
}

// ── legătura cu pagina (un singur exemplar pe tab) ───────────────────────────────────────────────────
type Wiring = { tracker: SongTracker; unsub: (() => void) | null; unlisten: () => void };
let wiring: Wiring | null = null;
let stopped = false;

function shutdown() {
  stopped = true;
  const w = wiring;
  wiring = null;
  if (!w) return;
  w.tracker.dispose();
  const off = w.unsub;
  w.unsub = null;
  safe(() => off?.());
  safe(w.unlisten);
}

function wire(): Wiring | null {
  if (wiring || stopped) return wiring;
  if (!supabase) {
    stopped = true; // mod local (fără Supabase): n-avem unde salva
    return null;
  }
  const db = supabase as unknown as HeatRpcClient;
  let hashP: Promise<string | null> | null = null;
  const hash = () =>
    (hashP ??= (async () => {
      let id = "";
      try {
        id = deviceId();
      } catch {
        return null; // localStorage blocat
      }
      if (!id || id === "server") return null; // fără localStorage: un id comun ar amesteca telefoanele într-un rând
      return deviceHash(id);
    })());
  void hash(); // calculat de acum: la primul rând e gata
  const sender = createHeatSender({ send: makeHeatRpc(db, hash), setTimer: (fn, ms) => setTimeout(fn, ms), onDisable: shutdown });
  const tracker = createSongTracker({
    emit: (r) => sender.push(r),
    qa: isQA,
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
    onIdle: () => {
      // a ieșit din pit: eliberăm abonarea la piesă (dacă pagina a plecat, canalul se închide)
      const w = wiring;
      const off = w?.unsub;
      if (w) w.unsub = null;
      safe(() => off?.());
    },
  });
  const hidden = () => tracker.checkpoint(Date.now());
  const onVis = () => {
    if (document.visibilityState === "hidden") hidden();
  };
  window.addEventListener("pagehide", hidden);
  document.addEventListener("visibilitychange", onVis);
  const unlisten = () => {
    window.removeEventListener("pagehide", hidden);
    document.removeEventListener("visibilitychange", onVis);
  };
  wiring = { tracker, unsub: null, unlisten };
  return wiring;
}

/**
 * Cârligul din publishScore(). Sincron, nu aruncă, nu trimite nimic pe loc (rândurile pleacă din coadă).
 * Pe server sau fără Supabase nu face nimic.
 */
export function observeScore(score: number): void {
  try {
    if (stopped || typeof window === "undefined" || typeof document === "undefined") return;
    const w = wire();
    if (!w) return;
    if (!w.unsub) w.unsub = onNowPlaying((p) => w.tracker.onSong(p, Date.now()));
    w.tracker.observe(score, Date.now());
  } catch {
    /* scorul pleacă oricum */
  }
}
