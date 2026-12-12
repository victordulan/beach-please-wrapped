// Evenimente anonime (Task 8): ref = id aleator de dispozitiv, fără date personale.
// Dacă Supabase sau tabelul lipsesc, nu se întâmplă nimic: tracking-ul nu strică niciodată UX-ul.
import { supabase } from "@/lib/supabase";
import { isQA } from "@/lib/qa";

export type EventType =
  | "wrapped_generated"
  | "story_shared"
  | "presale_click"
  | "mosh_peak"
  | "mosh_join"
  | "invite_click";

export type EventCount = { type: EventType; n: number; unique_refs: number; n_24h: number };

export function deviceId(): string {
  if (typeof localStorage === "undefined") return "server";
  let id = localStorage.getItem("bpw.deviceId");
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    localStorage.setItem("bpw.deviceId", id);
  }
  return id;
}

// Modul test (?qa) stă în lib/qa.ts, fără importuri: pastila „Mod test” îl ia de acolo fără supabase-js.
// Re-exportat aici, ca importurile vechi din @/lib/events să meargă în continuare.
export { isQA, qaExitHref, readQA } from "@/lib/qa";

export function track(type: EventType, ref: string = deviceId()): void {
  if (!supabase || isQA()) return;
  void supabase
    .from("events")
    .insert({ type, ref: ref.slice(0, 32) })
    .then(
      () => undefined,
      () => undefined,
    );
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
    const { data, error } = await supabase.from("event_counts").select("type,n,unique_refs,n_24h");
    if (error || !data) return { ok: false, counts: {} };
    return { ok: true, counts: Object.fromEntries((data as EventCount[]).map((r) => [r.type, r])) };
  } catch {
    return { ok: false, counts: {} };
  }
}
