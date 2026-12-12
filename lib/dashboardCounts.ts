// Contoarele live ale dashboard-ului (#30), pure, ca să le testăm: ce intră exact în cifra „din sală”.
// Reale = n − (n_demo ?? 0) din view-ul event_counts; „demo” = Wrapped-urile din /wrapped?demo (ref „demo”).
// Plus reperul de la tasta R / ?since=<ts> („+N în ultimele minute”) și cursul $→€ dintr-o singură sursă (#28).
import type { EventCount, EventType } from "@/lib/events";

export type Counts = Partial<Record<EventType, number>>;
/** Ce ne trebuie dintr-un rând event_counts. n_demo lipsește pe view-ul vechi (înainte de hardening.sql). */
export type CountRow = Pick<EventCount, "n" | "unique_refs"> & { n_demo?: number | null };
/** Contoarele ținute minte la tasta R: `at` = momentul răspunsului din care vin. */
export type Snapshot = { at: number; counts: Counts; unique: Counts };

const TYPES: readonly EventType[] = [
  "wrapped_generated",
  "story_shared",
  "presale_click",
  "mosh_peak",
  "mosh_join",
  "invite_click",
];

/** Evenimente reale: n − (n_demo ?? 0), niciodată sub 0. Rând lipsă → 0. */
export function realCount(row: CountRow | undefined): number {
  if (!row) return 0;
  return Math.max(0, row.n - (row.n_demo ?? 0));
}

/** Telefoane unice reale. Toate demo-urile au ref-ul „demo”, deci în unique_refs sunt un singur ref: −1 dacă există. */
export function realUnique(row: CountRow | undefined): number {
  if (!row) return 0;
  return Math.max(0, row.unique_refs - ((row.n_demo ?? 0) > 0 ? 1 : 0));
}

/** Din rândurile event_counts: totalurile reale și telefoanele unice reale, pe tip. */
export function realTotals(rows: Partial<Record<EventType, EventCount>>): { counts: Counts; unique: Counts } {
  const counts: Counts = {};
  const unique: Counts = {};
  for (const t of TYPES) {
    const row = rows[t];
    if (!row) continue;
    counts[t] = realCount(row);
    unique[t] = realUnique(row);
  }
  return { counts, unique };
}

/** Cât a crescut de la reper, pe tip. După golirea tabelului (acum < reper) arată 0, nu minus. */
export function deltaSince(now: Counts, base: Counts): Counts {
  const out: Counts = {};
  for (const t of TYPES) {
    const v = now[t];
    if (v === undefined) continue;
    out[t] = Math.max(0, v - (base[t] ?? 0));
  }
  return out;
}

/** Acordul cu „de”: 20 de minute, 101 minute, 120 de minute (ca plural() din lib/crew, fără importul lui). */
const de = (n: number) => (n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de " : "");

/**
 * „în ultimul minut” / „în ultimele 4 minute” / „în ultimele 20 de minute” / „în ultimele 3 ore”.
 * Rotunjit în sus, ca afirmația să fie mereu adevărată (tot ce s-a numărat a venit în fereastra asta).
 */
export function sinceLabel(sinceMs: number, nowMs: number): string {
  const minutes = Math.max(1, Math.ceil((nowMs - sinceMs) / 60_000));
  if (minutes === 1) return "în ultimul minut";
  if (minutes < 120) return `în ultimele ${minutes} ${de(minutes)}minute`;
  const hours = Math.ceil(minutes / 60);
  return `în ultimele ${hours} ${de(hours)}ore`;
}

/**
 * ?since=<ts>: null = fără parametru (fără diferențe pe ecran).
 * { at: null } = parametru fără ts valid: reperul se ia la primul răspuns. { at } = ts-ul unui reper ținut minte.
 */
export function parseSince(search: string): { at: number | null } | null {
  const q = new URLSearchParams(search);
  if (!q.has("since")) return null;
  const raw = q.get("since") ?? "";
  return { at: /^\d{10,16}$/.test(raw) ? Number(raw) : null };
}

function cleanCounts(x: unknown): Counts | null {
  if (!x || typeof x !== "object") return null;
  const out: Counts = {};
  for (const t of TYPES) {
    const v = (x as Record<string, unknown>)[t];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) out[t] = v;
  }
  return out;
}

/** Reperul din localStorage, doar dacă e exact cel din URL (`at`). Gunoi → null, fără să arunce. */
export function readSnapshot(raw: string | null, at: number): Snapshot | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown>;
    if (o?.at !== at) return null;
    const counts = cleanCounts(o.counts);
    const unique = cleanCounts(o.unique);
    return counts && unique ? { at, counts, unique } : null;
  } catch {
    return null;
  }
}

/** „1 $ ≈ 0,86 €”: cursul vine doar din data/dashboard-sim.json (usdToEur). */
export function fxLabel(usdToEur: number): string {
  return `1 $ ≈ ${usdToEur.toFixed(2).replace(".", ",")} €`;
}

/**
 * /dashboard?sim: rânduri simulate, marcate pe ecran, pentru repetiție fără Supabase (ca /battle?sim).
 * Cresc la fiecare 5 s de la deschiderea paginii și au și demo-uri, ca să se vadă că nu intră în cifra reală.
 */
export function simRows(elapsedMs: number): Partial<Record<EventType, EventCount>> {
  const k = Math.max(0, Math.floor(elapsedMs / 5000));
  const row = (type: EventType, n: number, unique: number, demo = 0): EventCount => ({
    type,
    n,
    unique_refs: Math.min(n, unique + (demo > 0 ? 1 : 0)),
    n_24h: n,
    n_demo: demo,
  });
  return {
    wrapped_generated: row("wrapped_generated", 31 + 2 * k, 24 + 2 * k, 6 + Math.floor(k / 3)),
    story_shared: row("story_shared", 14 + k, 11 + k),
    presale_click: row("presale_click", 9 + Math.floor(k / 2), 8 + Math.floor(k / 2)),
    mosh_join: row("mosh_join", 40 + 3 * k, 18 + k),
    mosh_peak: row("mosh_peak", 120 + 9 * k, 18 + k),
    invite_click: row("invite_click", 11 + k, 9 + k),
  };
}
