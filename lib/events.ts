// Evenimente anonime (Task 8): ref = id aleator de dispozitiv, fără date personale.
// Dacă Supabase sau tabelul lipsesc, nu se întâmplă nimic: tracking-ul nu strică niciodată UX-ul.
// Evenimentele pleacă prin rpc('track_event') (supabase/hardening.sql: tip și ref validate, limite pe ref și IP),
// ca nimeni să nu poată umfla cifrele cu cheia publică. Cât timp funcția lipsește, insert direct, ca înainte.
import { ledgerEvent } from "@/lib/ledger";
import { supabase } from "@/lib/supabase";

export type EventType =
  | "wrapped_generated"
  | "story_shared"
  | "presale_click"
  | "mosh_peak"
  | "mosh_join"
  | "invite_click";

/** n_demo = câte au ref „demo” (/wrapped?demo); vine din view după supabase/hardening.sql, până atunci lipsește. */
export type EventCount = { type: EventType; n: number; unique_refs: number; n_24h: number; n_demo?: number };

export function deviceId(): string {
  if (typeof localStorage === "undefined") return "server";
  let id = localStorage.getItem("bpw.deviceId");
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    localStorage.setItem("bpw.deviceId", id);
  }
  return id;
}

/**
 * Trafic de test (QA, repetiții): nu intră în cifrele de tracțiune. `?qa` o dată → ținut minte pe telefon;
 * `?qa=0` iese din modul ăsta.
 */
export function isQA(): boolean {
  try {
    const q = typeof location === "undefined" ? null : new URLSearchParams(location.search).get("qa");
    if (q === "0") {
      localStorage.removeItem("bpw.qa");
      return false;
    }
    if (q !== null) {
      localStorage.setItem("bpw.qa", "1");
      return true;
    }
    return typeof localStorage !== "undefined" && localStorage.getItem("bpw.qa") === "1";
  } catch {
    return false;
  }
}

/** Fără efecte: e activ modul test? ?qa în URL (altul decât ?qa=0) sau bpw.qa = "1" ținut minte. Pentru pastila „Mod test”. */
export function readQA(search: string, stored: string | null): boolean {
  const q = new URLSearchParams(search).get("qa");
  if (q === "0") return false;
  if (q !== null) return true;
  return stored === "1";
}

/** Link-ul de ieșire din modul test: aceeași pagină, ceilalți parametri rămân, qa=0. */
export function qaExitHref(pathname: string, search: string): string {
  const p = new URLSearchParams(search);
  p.set("qa", "0");
  return `${pathname}?${p.toString()}`;
}

/** Fără ref → id-ul dispozitivului. Nu aruncă niciodată (nici cu localStorage blocat). */
export function track(type: EventType, ref?: string): void {
  try {
    if (!supabase || isQA()) return;
    const r = (ref ?? deviceId()).slice(0, 32);
    ledgerEvent(type, r); // F11: lista locală «Ce a plecat», mascată; nu aruncă
    void send(supabase, type, r);
  } catch {
    // tracking-ul nu strică niciodată UX-ul
  }
}

/** Funcția lipsește din schemă (hardening.sql nerulat încă): PostgREST răspunde PGRST202, cu HTTP 404. */
function rpcMissing(r: { error: { code?: string } | null; status?: number }): boolean {
  return !!r.error && (r.error.code === "PGRST202" || r.status === 404);
}

async function send(db: NonNullable<typeof supabase>, type: EventType, ref: string): Promise<void> {
  try {
    const r = await db.rpc("track_event", { p_type: type, p_ref: ref });
    // Doar când lipsește funcția. Peste limite serverul ignoră în tăcere; alte erori nu ocolesc serverul.
    if (rpcMissing(r)) await db.from("events").insert({ type, ref });
  } catch {
    // rețea picată etc.: nimic
  }
}

export async function eventCounts(): Promise<Partial<Record<EventType, EventCount>>> {
  return (await eventCountsStatus()).counts;
}

/**
 * Ca eventCounts, plus `ok`: query-ul a mers (chiar dacă tabelul e gol, ex. după reset).
 * ok = false doar fără Supabase sau la eroare: abia atunci dashboard-ul arată „fără conexiune”.
 */
export async function eventCountsStatus(): Promise<{ ok: boolean; counts: Partial<Record<EventType, EventCount>> }> {
  if (!supabase) return { ok: false, counts: {} };
  try {
    // „*”: n_demo vine când view-ul îl are (după hardening.sql), fără să pice înainte
    const { data, error } = await supabase.from("event_counts").select("*");
    if (error || !data) return { ok: false, counts: {} };
    return { ok: true, counts: Object.fromEntries((data as EventCount[]).map((r) => [r.type, r])) };
  } catch {
    return { ok: false, counts: {} };
  }
}
