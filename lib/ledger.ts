// F11 «Ce a plecat de pe telefon»: lista locală a tot ce a încercat telefonul să trimită în rețea.
// - Zero importuri: intră în prima încărcare a lui /wrapped (prin lib/ai/client.ts).
// - Stă doar în sessionStorage (dispare cu tab-ul) și nu se urcă nicăieri.
// - Înainte să fie scris, fiecare payload e mascat: id-uri, coduri de crew, chei, porecle, nume de crew, poze.
// - record() și ajutoarele ledger*() sunt sincrone, limitate ca mărime și nu aruncă niciodată:
//   expeditorii de pe telefon (AI, premiile găștii, events, crew, realtime) le cheamă pe o singură linie,
//   fără să-și schimbe comportamentul.

export type LedgerDest = "claude" | "supabase" | "local";
export type LedgerKind = "ai_text" | "ai_images" | "event" | "crew" | "mosh" | "now_playing" | "delete";
export type LedgerValue = string | number | boolean | null | LedgerValue[] | { [k: string]: LedgerValue };
export type LedgerEntry = {
  id: number;
  at: number;
  dest: LedgerDest;
  kind: LedgerKind;
  label: string;
  fields: { [k: string]: LedgerValue };
  photos: number;
  count: number;
  note?: string;
};
export type RecordInput = {
  dest: LedgerDest;
  kind: LedgerKind;
  label: string;
  payload: unknown;
  photos?: number;
  coalesce?: boolean;
  note?: string;
};

export const LEDGER_KEY = "bpw.ledger"; // doar sessionStorage
export const LEDGER_MAX = 30;
export const MAX_STR = 120;
export const MAX_ARR = 60;
export const MAX_KEYS = 30;
/** 5: body-ul premiilor găștii are perechea fiecărui membru la adâncimea 4 (stats → members → [i] → companion). */
export const MAX_DEPTH = 5;
export const ID_MASK = "‹id aleator›";
export const CODE_MASK = "‹cod crew›";
export const SECRET_MASK = "‹ascuns›";
export const NICK_MASK = "‹porecla ta›";
export const NAME_MASK = "‹numele crew-ului›";

export const DEST_LABELS: Record<LedgerDest, string> = {
  claude: "Claude (AI), prin serverul nostru",
  supabase: "Supabase",
  local: "Nimic trimis",
};
export const EVENT_LABELS: Record<string, string> = {
  wrapped_generated: "Wrapped generat",
  story_shared: "Story distribuit",
  presale_click: "Click pe presale",
  mosh_peak: "Vârf de mosh",
  mosh_join: "Intrare în pit",
  invite_click: "Click pe o invitație",
};
export const CREW_LABELS: Record<string, string> = {
  crew_create: "Crew nou",
  crew_info: "Deschizi un crew",
  crew_get: "Citești membrii crew-ului",
  crew_join: "Intri în crew / îți actualizezi datele",
  crew_leave: "Ieși din crew",
};

const DESTS = new Set<string>(["claude", "supabase", "local"]);
const KINDS = new Set<string>(["ai_text", "ai_images", "event", "crew", "mosh", "now_playing", "delete"]);

// ── redact ──────────────────────────────────────────────────────────────────────────────────────────
const ID_KEYS = new Set(["deviceid", "p_device", "ref", "crewkey", "device_hash"]);
const CODE_KEYS = new Set(["code", "p_code", "crew_code"]);
const NICK_KEYS = new Set(["nickname", "p_nick"]);
const NAME_KEYS = new Set(["name", "p_name"]);
const FREE_KEYS = new Set(["sets", "topartist", "artist", "title", "persona", "suggestedpersona", "slotid", "type", "mode", "latestshot"]);
const SECRET_RE = /^(eyJ[\w-]{8,}|sk-[\w-]{8,}|sb_[\w-]{8,}|Bearer\s)|^[a-z0-9]{16,64}$/;
const CREW_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const GROUP_RE = /^[0-9A-F]{8}$/;

const cut = (s: string) => (s.length > MAX_STR ? s.slice(0, MAX_STR) + "…" : s);

function redactString(v: string, k: string): string {
  if (ID_KEYS.has(k)) return v === "demo" || v === "" ? v : ID_MASK;
  if (CODE_KEYS.has(k)) return v === "" ? v : GROUP_RE.test(v) ? `sha256:${v}` : CODE_MASK;
  if (NICK_KEYS.has(k)) return v === "" ? v : NICK_MASK;
  if (NAME_KEYS.has(k)) return v === "" ? v : NAME_MASK;
  if (FREE_KEYS.has(k)) return cut(v);
  if (SECRET_RE.test(v)) return SECRET_MASK;
  if (CREW_CODE_RE.test(v)) return CODE_MASK;
  return cut(v);
}

function isFile(v: object): boolean {
  return (
    (typeof Blob !== "undefined" && v instanceof Blob) ||
    (typeof ArrayBuffer !== "undefined" && (v instanceof ArrayBuffer || ArrayBuffer.isView(v)))
  );
}

const DROP = Symbol("drop");

function walk(value: unknown, k: string, depth: number, stack: WeakSet<object>): LedgerValue | typeof DROP {
  if (k === "images") return Array.isArray(value) ? `‹${value.length} poze›` : "‹poze›";
  switch (typeof value) {
    case "string":
      return redactString(value, k);
    case "number":
      return Number.isFinite(value) ? value : null;
    case "boolean":
      return value;
    case "bigint":
      return String(value);
    case "undefined":
    case "function":
    case "symbol":
      return DROP;
  }
  if (value === null) return null;
  const o = value as object;
  if (o instanceof Date) return Number.isNaN(o.getTime()) ? null : o.toISOString();
  if (isFile(o)) return "‹fișier›";
  if (stack.has(o)) return "‹ciclu›";
  if (depth >= MAX_DEPTH) return "…";
  stack.add(o);
  try {
    if (Array.isArray(o)) {
      const out: LedgerValue[] = [];
      for (let i = 0; i < Math.min(o.length, MAX_ARR); i++) {
        let item: unknown;
        try {
          item = o[i];
        } catch {
          out.push("‹eroare›");
          continue;
        }
        const r = walk(item, k, depth + 1, stack); // elementele moștenesc cheia părintelui
        out.push(r === DROP ? null : r);
      }
      if (o.length > MAX_ARR) out.push(`… +${o.length - MAX_ARR}`);
      return out;
    }
    const out: { [k: string]: LedgerValue } = {};
    for (const key of Object.keys(o).slice(0, MAX_KEYS)) {
      let v: unknown;
      try {
        v = (o as Record<string, unknown>)[key];
      } catch {
        out[key] = "‹eroare›";
        continue;
      }
      const r = walk(v, key.toLowerCase(), depth + 1, stack);
      if (r !== DROP) out[key] = r;
    }
    return out;
  } catch {
    return "‹eroare›";
  } finally {
    stack.delete(o);
  }
}

/** Pur. Ce poate apărea pe un proiector: id-uri, coduri, chei, porecle și poze sunt mascate; totul e limitat. */
export function redact(value: unknown, key = "", depth = 0): LedgerValue {
  try {
    const r = walk(value, key.toLowerCase(), depth, new WeakSet());
    return r === DROP ? null : r;
  } catch {
    return "‹eroare›";
  }
}

// ── stocarea ────────────────────────────────────────────────────────────────────────────────────────
function store(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null; // Safari poate arunca la simplul acces
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const fin = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

function valid(x: unknown): x is LedgerEntry {
  return (
    isObj(x) &&
    fin(x.id) &&
    fin(x.at) &&
    typeof x.dest === "string" &&
    DESTS.has(x.dest) &&
    typeof x.kind === "string" &&
    KINDS.has(x.kind) &&
    typeof x.label === "string" &&
    isObj(x.fields) &&
    fin(x.photos) &&
    fin(x.count) &&
    (x.note === undefined || typeof x.note === "string")
  );
}

let mem: LedgerEntry[] | null = null;
const listeners = new Set<() => void>();

function rows(): LedgerEntry[] {
  if (mem) return mem;
  let loaded: LedgerEntry[] = [];
  try {
    const raw = JSON.parse(store()?.getItem(LEDGER_KEY) ?? "[]") as unknown;
    if (Array.isArray(raw)) loaded = raw.filter(valid).slice(-LEDGER_MAX);
  } catch {
    loaded = [];
  }
  mem = loaded;
  return mem;
}

function persist(): void {
  try {
    store()?.setItem(LEDGER_KEY, JSON.stringify(mem ?? []));
  } catch {
    // plin sau blocat: rămâne doar în memorie
  }
}

function notify(): void {
  for (const l of [...listeners]) {
    try {
      l();
    } catch {
      /* un ascultător stricat nu oprește nimic */
    }
  }
}

const noWindow = () => typeof window === "undefined";

/** Nu aruncă niciodată. Pe server nu face nimic. */
export function record(input: RecordInput): void {
  try {
    if (noWindow() || !isObj(input)) return;
    const { dest, kind, label } = input;
    if (!DESTS.has(dest) || !KINDS.has(kind) || typeof label !== "string") return;
    const red = redact(input.payload);
    const fields: { [k: string]: LedgerValue } = isObj(red) ? (red as { [k: string]: LedgerValue }) : input.payload === undefined ? {} : { valoare: red };
    let images = 0;
    try {
      const im = isObj(input.payload) ? input.payload.images : undefined;
      images = Array.isArray(im) ? im.length : 0;
    } catch {
      images = 0;
    }
    const photos = fin(input.photos) ? Math.max(0, Math.round(input.photos)) : images;
    const note = typeof input.note === "string" ? cut(input.note) : undefined;
    const list = rows();
    const at = Date.now();
    const i = input.coalesce ? list.findIndex((r) => r.dest === dest && r.kind === kind && r.label === label) : -1;
    if (i >= 0) {
      const old = list[i];
      list.splice(i, 1);
      list.push({ ...old, at, fields, count: old.count + 1, photos: old.photos + photos, ...(note ? { note } : {}) });
    } else {
      const id = list.reduce((m, r) => Math.max(m, r.id), 0) + 1;
      list.push({ id, at, dest, kind, label: cut(label), fields, photos, count: 1, ...(note ? { note } : {}) });
    }
    while (list.length > LEDGER_MAX) list.shift();
    persist();
    notify();
  } catch {
    // lista e un extra: nu strică niciodată o trimitere
  }
}

/** Cele mai vechi primele. O copie. [] pe server sau la gunoi. */
export function readLedger(): LedgerEntry[] {
  try {
    if (noWindow()) return [];
    return JSON.parse(JSON.stringify(rows())) as LedgerEntry[];
  } catch {
    return [];
  }
}

export function clearLedger(): void {
  try {
    mem = [];
    store()?.removeItem(LEDGER_KEY);
  } catch {
    /* nimic */
  }
  notify();
}

export function onLedger(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

export function ledgerSummary(e: LedgerEntry[]): { sends: number; photos: number; dests: LedgerDest[] } {
  let sends = 0;
  let photos = 0;
  const dests: LedgerDest[] = [];
  for (const r of e) {
    photos += r.photos;
    if (r.dest === "local") continue;
    sends += r.count;
    if (!dests.includes(r.dest)) dests.push(r.dest);
  }
  return { sends, photos, dests };
}

/** Câmpurile din fields.stats (rândul AI), altfel din fields. */
export function fieldCount(e: LedgerEntry): number {
  const s = e.fields.stats;
  return Object.keys(isObj(s) ? s : e.fields).length;
}

// ── cele 4 cârlige (o linie la fiecare expeditor) ──────────────────────────────────────────────────
/** lib/ai/client.ts call(): exact ce pleacă spre /api/analyze, fără conținutul pozelor (doar numărul lor). */
export function ledgerAI(body: { mode: string; stats: unknown; deviceId?: string; images?: unknown[] }): void {
  try {
    const img = body.mode === "images";
    record({
      dest: "claude",
      kind: img ? "ai_images" : "ai_text",
      label: img ? "Statistici + poze micșorate, cu fețele blurate (cu acordul tău)" : "Statistici anonime pentru textele Wrapped-ului",
      payload: { mode: body.mode, stats: body.stats, deviceId: body.deviceId },
      photos: Array.isArray(body.images) ? body.images.length : 0,
    });
  } catch {
    /* nimic */
  }
}

/**
 * lib/ai/crewAwardsClient.ts fetchCrewAwards(): exact body-ul spre /api/crew-awards ({ stats, deviceId }).
 * stats = M1…Mn și cifre, inclusiv ale celorlalți membri; deviceId-ul apare mascat.
 */
export function ledgerCrewAwards(body: { stats: unknown; deviceId?: string }): void {
  try {
    const members = (body as { stats?: { members?: unknown } } | null)?.stats?.members;
    const n = Array.isArray(members) ? members.length : 0;
    record({
      dest: "claude",
      kind: "ai_text",
      label: n ? `Premiile găștii: cifre anonime pentru M1…M${n}` : "Premiile găștii: cifre anonime",
      payload: body,
      note: "Pleacă și cifrele celorlalți din crew. Fără porecle, fără numele sau codul crew-ului.",
    });
  } catch {
    /* nimic */
  }
}

/** lib/events.ts track(): doar după garda Supabase/QA, deci doar ce chiar pleacă. */
export function ledgerEvent(type: string, ref: string): void {
  try {
    const label = Object.hasOwn(EVENT_LABELS, type) ? EVENT_LABELS[type] : String(type);
    record({ dest: "supabase", kind: "event", label: `Cifră anonimă: ${label}`, payload: { type, ref: String(ref).slice(0, 32) } });
  } catch {
    /* nimic */
  }
}

/** lib/crewApi.ts call(): citirile repetate (crew_info, crew_get) se strâng într-un singur rând ×N. */
export function ledgerCrew(fn: string, args: Record<string, unknown>): void {
  try {
    const label = Object.hasOwn(CREW_LABELS, fn) ? CREW_LABELS[fn] : String(fn);
    record({ dest: "supabase", kind: "crew", label, payload: args, coalesce: fn === "crew_info" || fn === "crew_get" });
  } catch {
    /* nimic */
  }
}

// Eticheta fiecărui topic realtime; orice alt topic e „ce cântă acum” (stage).
const BROADCAST_ROWS: Record<string, { kind: LedgerKind; label: string }> = {
  mosh: { kind: "mosh", label: "Scorul live spre ecranul mare" },
  drop_res: { kind: "mosh", label: "Rezultatul tău din drop, spre proiector" }, // THE DROP (F1), de pe telefon
  drop: { kind: "now_playing", label: "Drop-ul, de la proiector spre telefoane" }, // THE DROP (F1), de pe /drop
};
const STAGE_ROW: { kind: LedgerKind; label: string } = { kind: "now_playing", label: "Melodia de pe scenă, spre telefoane" };

/** lib/realtime.ts rawSend(): un rând ×N per canal. live = Supabase; altfel doar între taburi (BroadcastChannel). */
export function ledgerBroadcast(topic: string, payload: unknown, live: boolean): void {
  try {
    const row = typeof topic === "string" && Object.hasOwn(BROADCAST_ROWS, topic) ? BROADCAST_ROWS[topic] : STAGE_ROW;
    record({
      dest: live ? "supabase" : "local",
      kind: row.kind,
      label: row.label,
      payload,
      coalesce: true,
    });
  } catch {
    /* nimic */
  }
}

/** Demo-ul cu textul AI din memoria telefonului (bpw.demoAI.*): acum nu pleacă nimic, dar arătăm ce a plecat prima dată. */
export function ledgerFromCache(stats: unknown): void {
  try {
    record({
      dest: "local",
      kind: "ai_text",
      label: "Textele demo, din memoria telefonului",
      payload: { mode: "text", stats },
      note: "Acum n-a plecat nimic. Prima dată au plecat exact câmpurile astea.",
    });
  } catch {
    /* nimic */
  }
}
