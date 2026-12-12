// Evenimente anonime (Task 8): ref = id aleator de dispozitiv, fără date personale.
// Dacă Supabase sau tabelul lipsesc, nu se întâmplă nimic: tracking-ul nu strică niciodată UX-ul.
import { supabase } from "@/lib/supabase";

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

export function track(type: EventType, ref: string = deviceId()): void {
  if (!supabase) return;
  void supabase
    .from("events")
    .insert({ type, ref: ref.slice(0, 32) })
    .then(
      () => undefined,
      () => undefined,
    );
}

export async function eventCounts(): Promise<Partial<Record<EventType, EventCount>>> {
  if (!supabase) return {};
  const { data, error } = await supabase.from("event_counts").select("type,n,unique_refs,n_24h");
  if (error || !data) return {};
  return Object.fromEntries((data as EventCount[]).map((r) => [r.type, r]));
}
