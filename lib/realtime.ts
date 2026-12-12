import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

// Canale publice Supabase Realtime (broadcast), fără auth.
// Telefoanele trimit pe `mosh` prin REST (httpSend) și NU se abonează la el
// (planul Free numără fiecare livrare). Se abonează doar la `stage`.

const channels = new Map<string, RealtimeChannel>();

function channel(name: "mosh" | "stage"): RealtimeChannel | null {
  if (!supabase) return null;
  let ch = channels.get(name);
  if (!ch) {
    ch = supabase.channel(name, { config: { broadcast: { self: false } } });
    channels.set(name, ch);
  }
  return ch;
}

export const realtimeAvailable = () => supabase !== null;

export async function publishScore(p: MoshBroadcast): Promise<boolean> {
  const ch = channel("mosh");
  if (!ch) return false;
  const r = await ch.httpSend("score", p).catch(() => ({ success: false as const }));
  return r.success;
}

export async function publishNowPlaying(p: NowPlaying): Promise<boolean> {
  const ch = channel("stage");
  if (!ch) return false;
  const r = await ch.httpSend("now_playing", p).catch(() => ({ success: false as const }));
  return r.success;
}

function listen<T>(name: "mosh" | "stage", event: string, cb: (p: T) => void): () => void {
  if (!supabase) return () => {};
  // Canal separat pentru ascultare, ca să nu amestecăm cu cel folosit la trimitere.
  const ch = supabase
    .channel(name, { config: { broadcast: { self: false } } })
    .on("broadcast", { event }, (msg) => cb(msg.payload as T))
    .subscribe();
  return () => {
    supabase?.removeChannel(ch);
  };
}

export const onScores = (cb: (p: MoshBroadcast) => void) => listen<MoshBroadcast>("mosh", "score", cb);
export const onNowPlaying = (cb: (p: NowPlaying) => void) => listen<NowPlaying>("stage", "now_playing", cb);
