// F4 /label, partea de citire: agregatele Song Heat (supabase/song_heat.sql → view-ul song_heat_agg), clasamentul,
// raportul pentru artist și polling-ul. Pur, în afară de requestLabelBrief (fetch) și cache-ul din localStorage.
//
// Raportul: la Claude pleacă doar cifre, piesele ca #1…#n în ordinea în care s-au cântat (briefInput). Titlurile
// rămân aici și se pun înapoi în text cu fillSongRefs. Orice eșec (rețea, refuz, timeout, raport invalid) → templateBrief,
// același format, scris local, fără AI. Nu importă lib/realtime și nici lib/songHeat: pagina nu are nevoie de ele.
import { type BriefSong, cleanBrief, type LabelBrief, LabelBriefRequest, MAX_BRIEF_SONGS } from "@/lib/ai/labelBriefSchema";
import { record } from "@/lib/ledger";
import { readQA } from "@/lib/qa";

export type SongHeatAgg = {
  key: string;
  artist: string;
  title: string;
  /** Câte telefoane au trimis un rând pentru piesa asta. */
  phones: number;
  /** Media scorurilor medii (0–100), cu o zecimală. */
  avg: number;
  /** Cel mai mare vârf (0–100). */
  peak: number;
  /** Cât a stat în medie un telefon în pit pe piesa asta (s). */
  seconds: number;
  /** ms; 0 = necunoscut. */
  firstAt: number;
  lastAt: number;
};
export type OrderedSong = SongHeatAgg & { idx: number };
export type AggAnswer = { data: unknown; error: unknown; status?: number };
export type AggResult = { status: "ok"; songs: SongHeatAgg[] } | { status: "not_ready" } | { status: "error" };
export type AggQuery = (view: string) => PromiseLike<AggAnswer>;
export type Confidence = "slab" | "orientativ" | "solid";
export type BriefSource = "ai" | "template";
export type BriefResult = { source: BriefSource; brief: LabelBrief };
export type CachedBrief = {
  at: number;
  source: BriefSource;
  brief: LabelBrief;
  titles: Record<number, string>;
  songs: BriefSong[];
  fp: string;
  qa: boolean;
};

export const SONG_HEAT_VIEW = "song_heat_agg";
/** La fel, plus rândurile din modul test (?qa). */
export const SONG_HEAT_VIEW_ALL = "song_heat_agg_all";
export const AGG_COLUMNS = "song_key,artist,title,phones,avg_mean,peak,avg_seconds,first_at,last_at";
export const POLL_MS = 3_000;
export const LOAD_TIMEOUT_MS = 8_000;
/** Serverul renunță la Claude după 12 s; aici mai lăsăm loc pentru rețea. */
export const BRIEF_TIMEOUT_MS = 15_000;
export const BRIEF_CACHE_KEY = "bpw.labelBrief.v1";
/** Datele reale „țin” clasamentul de la 3 piese cu cel puțin 2 telefoane fiecare; sub atât apar și cardurile simulate. */
export const REAL_MIN_SONGS = 3;
export const REAL_MIN_PHONES = 2;

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const round1 = (n: number) => Math.round(n * 10) / 10;
const clip = (s: string) => Array.from(s).slice(0, 80).join("").trim();
/** 72.4 → „72,4”; 70 → „70”. */
const dec = (n: number) => String(round1(n)).replace(".", ",");
/** Pluralul românesc: 1 telefon, 3 telefoane, 20 de telefoane. */
function plural(n: number, one: string, many: string): string {
  if (n === 1) return `1 ${one}`;
  const de = n >= 20 && (n % 100 === 0 || n % 100 >= 20);
  return `${n} ${de ? "de " : ""}${many}`;
}
/** Cu zecimale fără „de” („23,3 puncte”); întregi după regula de plural („20 de puncte”). */
const points = (n: number) => {
  const r = round1(n);
  return Number.isInteger(r) ? plural(r, "punct", "puncte") : `${dec(r)} puncte`;
};

function num(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return Number.NaN;
}
function time(v: unknown): number {
  if (typeof v !== "string") return 0;
  const t = Date.parse(v);
  return Number.isFinite(t) ? t : 0;
}

/** Rândurile din view, curățate. avg_mean vine ca text (numeric din Postgres). Fără titlu sau telefoane → aruncat. */
export function parseAggRows(raw: unknown): SongHeatAgg[] {
  if (!Array.isArray(raw)) return [];
  const out: SongHeatAgg[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object" || Array.isArray(r)) continue;
    const o = r as Record<string, unknown>;
    const key = typeof o.song_key === "string" ? o.song_key : "";
    const title = typeof o.title === "string" ? clip(o.title) : "";
    const phones = Math.floor(num(o.phones));
    if (!key || !title || !Number.isFinite(phones) || phones < 1) continue;
    const avg = num(o.avg_mean);
    const peak = num(o.peak);
    const sec = num(o.avg_seconds);
    out.push({
      key,
      artist: typeof o.artist === "string" ? clip(o.artist) : "",
      title,
      phones: Math.min(phones, 100_000),
      avg: Number.isFinite(avg) ? round1(clamp(avg, 0, 100)) : 0,
      peak: Number.isFinite(peak) ? Math.round(clamp(peak, 0, 100)) : 0,
      seconds: Number.isFinite(sec) ? Math.round(clamp(sec, 0, 3600)) : 0,
      firstAt: time(o.first_at),
      lastAt: time(o.last_at),
    });
  }
  return out;
}

// View-ul lipsește (SQL-ul nerulat) sau n-are drepturi: nu are rost să tot întrebăm.
const NOT_READY = new Set(["PGRST205", "PGRST202", "PGRST106", "42P01", "42501"]);
function viewMissing(err: unknown, status?: number): boolean {
  if (status === 404 || status === 401 || status === 403) return true;
  if (!err || typeof err !== "object") return false;
  const e = err as { code?: unknown; message?: unknown };
  const code = typeof e.code === "string" ? e.code : "";
  const msg = typeof e.message === "string" ? e.message : "";
  return NOT_READY.has(code) || /could not find the (table|relation)|does not exist|permission denied/i.test(msg);
}

export function aggResult(a: AggAnswer): AggResult {
  if (a.error) return viewMissing(a.error, a.status) ? { status: "not_ready" } : { status: "error" };
  return { status: "ok", songs: parseAggRows(a.data) };
}

/** Citește view-ul (cu sau fără rândurile de test). Nu aruncă; agățat peste timeoutMs → error. */
export async function loadSongHeat(query: AggQuery | null, includeQa: boolean, timeoutMs = LOAD_TIMEOUT_MS): Promise<AggResult> {
  if (!query) return { status: "not_ready" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const r = await Promise.race([
      Promise.resolve().then(() => query(includeQa ? SONG_HEAT_VIEW_ALL : SONG_HEAT_VIEW)),
      new Promise<null>((res) => {
        timer = setTimeout(() => res(null), timeoutMs);
      }),
    ]);
    return r ? aggResult(r) : { status: "error" };
  } catch {
    return { status: "error" };
  } finally {
    clearTimeout(timer);
  }
}

/** Ultimele 30 de piese, în ordinea în care au început, numerotate #1…#n. */
export function playOrder(rows: readonly SongHeatAgg[]): OrderedSong[] {
  return [...rows]
    .sort((a, b) => a.firstAt - b.firstAt || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
    .slice(-MAX_BRIEF_SONGS)
    .map((s, i) => ({ ...s, idx: i + 1 }));
}

const artistPart = (key: string) => key.slice(0, Math.max(0, key.indexOf("|")));

/**
 * Raportul e pe un singur set („mută #2 spre final” n-are sens între artiști): piesele artistului care a început
 * ultima piesă, după partea de artist din cheie (normalizată pe telefon). Ordinea din listă rămâne.
 */
export function currentSet(rows: readonly SongHeatAgg[]): SongHeatAgg[] {
  if (!rows.length) return [];
  const latest = rows.reduce((a, b) => (b.firstAt > a.firstAt ? b : a));
  const who = artistPart(latest.key);
  return rows.filter((r) => artistPart(r.key) === who);
}

/** Clasamentul: media, apoi câte telefoane, apoi ordinea din set. Nu modifică lista primită. */
export function rankSongs(order: readonly OrderedSong[]): OrderedSong[] {
  return [...order].sort((a, b) => b.avg - a.avg || b.phones - a.phones || a.idx - b.idx);
}

export function confidenceOf(phones: number): Confidence {
  return phones >= 10 ? "solid" : phones >= 3 ? "orientativ" : "slab";
}

export function realEnough(rows: readonly SongHeatAgg[]): boolean {
  return rows.filter((r) => r.phones >= REAL_MIN_PHONES).length >= REAL_MIN_SONGS;
}

/**
 * Modul test al proiectorului: doar ?qa din URL-ul lui, fără bpw.qa ținut minte și fără să-l scrie (isQA() face
 * ambele). Altfel, după repetiția pe /label?qa, /label de la demo ar include rândurile de test, iar QR-ul ar trimite
 * telefoanele juriului în /mosh?qa.
 */
export function labelQaMode(search: string): boolean {
  return readQA(search, null);
}

/** Ce pleacă la Claude (doar cifre) și titlurile care rămân aici, pe aceiași indici. Primește ieșirea din playOrder. */
export function briefInput(order: readonly OrderedSong[]): { songs: BriefSong[]; titles: Record<number, string> } {
  const last = order.slice(-MAX_BRIEF_SONGS);
  const titles: Record<number, string> = {};
  const songs = last.map((s, i): BriefSong => {
    titles[i + 1] = s.title;
    return { idx: i + 1, phones: s.phones, avg: round1(s.avg), peak: s.peak, seconds: s.seconds };
  });
  return { songs, titles };
}

/** Se schimbă doar când se schimbă cifrele: același set de date → același raport, fără un apel nou. */
export function briefFingerprint(songs: readonly BriefSong[]): string {
  return songs.map((s) => `${s.idx}:${s.phones}:${s.avg}:${s.peak}:${s.seconds}`).join("|");
}

/** „#2” → „„Titlu””, pentru indicii pe care îi știm. Restul rămâne cum e. */
export function fillSongRefs(text: string, titles: Readonly<Record<number, string>>): string {
  return text.replace(/#(\d{1,2})(?!\d)/g, (m, d: string) => {
    const t = titles[Number(d)];
    return typeof t === "string" && t ? `„${t}”` : m;
  });
}

/** Raportul fără AI: din aceleași cifre, instant. Același format ca al lui Claude, deci trece prin cleanBrief. */
export function templateBrief(songs: readonly BriefSong[]): LabelBrief {
  if (!songs.length) {
    return {
      bestSongIdx: 1,
      insights: ["Nicio piesă măsurată încă.", "Raportul pornește după prima piesă din pit.", "Intră în pit cu telefonul."],
      setlistMove: "Ordinea din set se judecă după cel puțin 3 piese măsurate.",
      sponsorMomentIdx: 1,
    };
  }
  const best = [...songs].sort((a, b) => b.avg - a.avg || b.phones - a.phones || a.idx - b.idx)[0];
  const sponsor = [...songs].sort((a, b) => b.peak - a.peak || b.avg - a.avg || a.idx - b.idx)[0];
  const n = songs.length;
  const phones = songs.map((s) => s.phones);
  const minP = Math.min(...phones);
  const maxP = Math.max(...phones);
  const setAvg = songs.reduce((t, s) => t + s.avg, 0) / n;
  const diff = best.avg - setAvg;

  const insights = [`#${best.idx} a ridicat pit-ul cel mai tare: media ${dec(best.avg)} din 100, pe ${plural(best.phones, "telefon", "telefoane")}.`];
  if (n === 1) insights.push("O singură piesă măsurată până acum: comparația vine cu următoarele.");
  else if (round1(diff) < 0.1) insights.push(`Pit-ul a ținut același nivel pe tot setul: media ${dec(setAvg)} din 100.`);
  else insights.push(`Față de media setului (${dec(setAvg)}), #${best.idx} e cu ${points(diff)} peste.`);
  insights.push(
    minP >= 10
      ? `Eșantion solid: cel puțin ${plural(minP, "telefon", "telefoane")} pe fiecare piesă.`
      : `Eșantion mic: ${minP === maxP ? plural(minP, "telefon", "telefoane") : `între ${minP} și ${plural(maxP, "telefon", "telefoane")}`} pe piesă, deci cifrele sunt orientative.`,
  );

  let setlistMove = "Ordinea din set se judecă după cel puțin 3 piese măsurate; până atunci, cifrele de mai sus.";
  if (n >= 3) {
    setlistMove =
      best.idx > n - Math.ceil(n / 3)
        ? `Păstrează #${best.idx} spre final: acolo a prins sala cel mai bine.`
        : `Mută #${best.idx} spre final: a ținut pit-ul cel mai sus (media ${dec(best.avg)}).`;
  }
  return { bestSongIdx: best.idx, insights, setlistMove, sponsorMomentIdx: sponsor.idx };
}

/**
 * Raportul de la /api/label-brief. Nu aruncă niciodată: orice eșec → templateBrief. În cerere pleacă exact
 * { songs } cu cifre (fără titluri, artiști, porecle sau id-uri); limita e pe IP și globală, pe server.
 */
export async function requestLabelBrief(
  songs: readonly BriefSong[],
  opts: { fetchImpl?: typeof fetch; timeoutMs?: number } = {},
): Promise<BriefResult> {
  const fallback = (): BriefResult => ({ source: "template", brief: templateBrief(songs) });
  const body = { songs: songs.map((s) => ({ idx: s.idx, phones: s.phones, avg: s.avg, peak: s.peak, seconds: s.seconds })) };
  if (!LabelBriefRequest.safeParse(body).success) return fallback();
  const f = opts.fetchImpl ?? (typeof fetch === "function" ? fetch : null);
  if (!f) return fallback();
  // F11: lista «Ce a plecat» a laptopului (nu aruncă)
  record({ dest: "claude", kind: "ai_text", label: "Raportul pentru artist: doar cifre, piesele ca #1, #2…", payload: body });
  const ms = opts.timeoutMs ?? BRIEF_TIMEOUT_MS;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const work = (async () => {
    const res = await f("/api/label-brief", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: typeof AbortSignal !== "undefined" && "timeout" in AbortSignal ? AbortSignal.timeout(ms) : undefined,
    });
    if (!res.ok) return null;
    return cleanBrief(await res.json(), songs.length);
  })().catch(() => null);
  try {
    const brief = await Promise.race([
      work,
      new Promise<null>((res) => {
        timer = setTimeout(() => res(null), ms);
      }),
    ]);
    return brief ? { source: "ai", brief } : fallback();
  } catch {
    return fallback();
  } finally {
    clearTimeout(timer);
  }
}

/** Raportul salvat pe laptop, validat din nou (proiectorul nu rămâne gol după un refresh). Gunoi → null. */
export function readCachedBrief(raw: string | null): CachedBrief | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Record<string, unknown> | null;
    if (!o || typeof o !== "object") return null;
    const at = Number(o.at);
    if (!Number.isFinite(at) || at <= 0) return null;
    if (o.source !== "ai" && o.source !== "template") return null;
    const req = LabelBriefRequest.safeParse({ songs: o.songs });
    if (!req.success) return null;
    const songs = req.data.songs;
    const brief = cleanBrief(o.brief, songs.length);
    if (!brief) return null;
    const titles: Record<number, string> = {};
    const t = o.titles && typeof o.titles === "object" ? (o.titles as Record<string, unknown>) : {};
    for (let i = 1; i <= songs.length; i++) {
      const v = t[String(i)];
      if (typeof v === "string" && v.trim()) titles[i] = clip(v);
    }
    return { at, source: o.source, brief, titles, songs, fp: briefFingerprint(songs), qa: o.qa === true };
  } catch {
    return null;
  }
}

export function loadCachedBrief(): CachedBrief | null {
  try {
    return readCachedBrief(localStorage.getItem(BRIEF_CACHE_KEY));
  } catch {
    return null;
  }
}

/** Pe laptop, în localStorage (îl șterge și «Șterge datele mele»: toate cheile bpw.*). */
export function saveCachedBrief(c: CachedBrief): void {
  try {
    localStorage.setItem(BRIEF_CACHE_KEY, JSON.stringify(c));
  } catch {
    /* plin sau blocat: raportul rămâne doar pe ecran */
  }
}

// ── polling: la fiecare 3 s, doar cât tab-ul e vizibil, câte o cerere pe rând ──────────────────────────
export type Poller = { start(): void; stop(): void; kick(): void };

/**
 * run() întoarce false ca să oprească polling-ul (ex. SQL-ul nerulat); îl pornește din nou doar start().
 * Tab ascuns: următorul tick nu mai cere nimic și se oprește până la kick() (visibilitychange) sau start().
 */
export function createPoller(d: {
  run: () => Promise<boolean | void> | boolean | void;
  everyMs: number;
  visible: () => boolean;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (h: unknown) => void;
}): Poller {
  let state: "on" | "paused" | "off" = "off";
  let timer: unknown = null;
  let busy = false;
  let gen = 0;

  function clear() {
    if (timer === null) return;
    const h = timer;
    timer = null;
    try {
      d.clearTimer(h);
    } catch {
      /* nimic */
    }
  }

  function schedule() {
    if (state !== "on" || busy || timer !== null) return;
    timer = d.setTimer(() => {
      timer = null;
      void tick();
    }, d.everyMs);
  }

  async function tick() {
    if (state !== "on" || busy) return;
    let vis = true;
    try {
      vis = d.visible();
    } catch {
      vis = true;
    }
    if (!vis) {
      state = "paused";
      return;
    }
    busy = true;
    const g = gen;
    let r: boolean | void = undefined;
    try {
      r = await d.run();
    } catch {
      r = undefined; // o eroare trecătoare nu oprește polling-ul
    }
    busy = false;
    if (r === false && g === gen) {
      state = "off";
      return;
    }
    schedule();
  }

  return {
    start() {
      if (state === "on" && (busy || timer !== null)) return;
      state = "on";
      gen += 1;
      clear();
      void tick();
    },
    stop() {
      state = "off";
      gen += 1;
      clear();
    },
    kick() {
      if (state === "off" || busy) return;
      state = "on";
      clear();
      void tick();
    },
  };
}
