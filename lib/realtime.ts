// Canalele realtime: telefoane → ecranul mare (`mosh`) și ecranul mare → telefoane (`stage`).
// Telefoanele NU se abonează la `mosh` (fiecare livrare se numără pe planul Free).
// Fără Supabase (variabile lipsă) cade pe BroadcastChannel: merge între taburi din același browser.

import type { RealtimeChannel } from "@supabase/supabase-js";
import { cleanNickname } from "@/lib/nickname";
import { supabase } from "@/lib/supabase";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

export type { MoshBroadcast, NowPlaying };

const MOSH = "mosh";
const STAGE = "stage";
const EV_SCORE = "score";
const EV_NOW = "now_playing";

export const realtimeMode: "supabase" | "local" = supabase ? "supabase" : "local";
/** true doar cu Supabase (ecranul mare pe alt dispozitiv). */
export const realtimeAvailable = () => supabase !== null;

// supabase.channel() întoarce canalul existent pe același topic, deci trimiterea și
// ascultarea pe același topic împart obiectul. Un singur ascultător per topic per pagină.
function channel(topic: string): RealtimeChannel {
  return supabase!.channel(topic, { config: { broadcast: { self: false, ack: false } } });
}

// --- mod local (fără Supabase) ---
const locals = new Map<string, BroadcastChannel>();
function local(topic: string): BroadcastChannel | null {
  if (typeof BroadcastChannel === "undefined") return null;
  let bc = locals.get(topic);
  if (!bc) {
    bc = new BroadcastChannel(`bpw-${topic}`);
    locals.set(topic, bc);
  }
  return bc;
}

async function send(topic: string, event: string, payload: unknown): Promise<boolean> {
  if (!supabase) {
    local(topic)?.postMessage({ event, payload });
    return true;
  }
  try {
    const r = await channel(topic).httpSend(event, payload, { timeout: 4000 });
    return r.success;
  } catch {
    return false;
  }
}

function listen<T>(topic: string, event: string, cb: (p: T) => void): () => void {
  if (!supabase) {
    const bc = local(topic);
    if (!bc) return () => {};
    const h = (m: MessageEvent) => {
      if (m.data?.event === event) cb(m.data.payload as T);
    };
    bc.addEventListener("message", h);
    return () => bc.removeEventListener("message", h);
  }
  // .on() trebuie pus înainte de subscribe().
  const ch = channel(topic);
  ch.on("broadcast", { event }, (msg) => cb(msg.payload as T)).subscribe();
  return () => {
    void supabase!.removeChannel(ch);
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export function publishScore(p: MoshBroadcast): Promise<boolean> {
  return send(MOSH, EV_SCORE, p);
}

/** Validează pe ecranul mare: scor limitat la 0–100, nickname scurt. */
export function onScores(cb: (p: MoshBroadcast) => void): () => void {
  return listen<MoshBroadcast>(MOSH, EV_SCORE, (p) => {
    if (!p || typeof p.deviceId !== "string" || typeof p.score !== "number") return;
    cb({
      deviceId: p.deviceId.slice(0, 64),
      nickname: cleanNickname(String(p.nickname ?? "")),
      score: clamp(Math.round(p.score), 0, 100),
      peakG: clamp(Number(p.peakG) || 0, 0, 30),
      at: Number(p.at) || Date.now(),
    });
  });
}

export function publishNowPlaying(p: NowPlaying): Promise<boolean> {
  return send(STAGE, EV_NOW, p);
}

export function onNowPlaying(cb: (p: NowPlaying) => void): () => void {
  return listen<NowPlaying>(STAGE, EV_NOW, (p) => {
    if (!p || typeof p.title !== "string") return;
    cb({ artist: String(p.artist ?? ""), title: p.title, startedAt: Number(p.startedAt) || Date.now() });
  });
}
