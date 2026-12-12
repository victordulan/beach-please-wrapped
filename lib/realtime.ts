// Canalele realtime: telefoane → ecranul mare (`mosh`) și ecranul mare → telefoane (`stage`).
// Telefoanele NU se abonează la `mosh` (fiecare livrare se numără pe planul Free).
// Fără Supabase (variabile lipsă) cade pe BroadcastChannel: merge între taburi din același browser.
//
// Robustețe (lib/realtimeLink.ts):
//   - trimiterile merg prin REST (httpSend): nu au nevoie de SUBSCRIBED; una singură în zbor, doar ultima așteaptă;
//   - offline: nu încercăm deloc, păstrăm ultimul payload și îl trimitem la evenimentul „online”;
//   - abonările se refac singure, cu backoff, după CHANNEL_ERROR / TIMED_OUT / CLOSED, și imediat când
//     telefonul revine online sau tab-ul revine din fundal (iOS);
//   - realtimeStatus() / onRealtimeStatus(): „live” | „connecting” | „offline”, pentru pastila din /mosh.
// Nimic de aici nu aruncă spre UI.

import type { RealtimeChannel } from "@supabase/supabase-js";
import { cleanCrewTag } from "@/lib/crewBattle";
import { cleanNickname } from "@/lib/nickname";
import {
  type ChannelLike,
  combineStatus,
  createLatestSender,
  type LinkEnv,
  type LinkStatus,
  type Subscription,
  subscribeWithRetry,
} from "@/lib/realtimeLink";
import { supabase } from "@/lib/supabase";
import type { MoshBroadcast, NowPlaying } from "@/lib/types";

export type { LinkStatus, MoshBroadcast, NowPlaying };

const MOSH = "mosh";
const STAGE = "stage";
const EV_SCORE = "score";
const EV_NOW = "now_playing";
const SEND_TIMEOUT_MS = 4000;

export const realtimeMode: "supabase" | "local" = supabase ? "supabase" : "local";
/** true doar cu Supabase (ecranul mare pe alt dispozitiv). */
export const realtimeAvailable = () => supabase !== null;

const isOnline = () => typeof navigator === "undefined" || navigator.onLine !== false;
const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* nimic din UI nu strică legătura */
  }
};

// supabase.channel() întoarce canalul existent pe același topic, deci trimiterea și
// ascultarea pe același topic împart obiectul. Un singur ascultător per topic per pagină.
const CHANNEL_OPTS = { config: { broadcast: { self: false, ack: false } } };
const sb = supabase;
const env: LinkEnv | null = sb
  ? {
      open: (topic) => sb.channel(topic, CHANNEL_OPTS) as unknown as ChannelLike,
      close: (ch) => sb.removeChannel(ch as unknown as RealtimeChannel),
      online: isOnline,
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
      random: Math.random,
    }
  : null;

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

async function rawSend(topic: string, event: string, payload: unknown): Promise<boolean> {
  try {
    if (!sb) {
      local(topic)?.postMessage({ event, payload });
      return true;
    }
    const r = await sb.channel(topic, CHANNEL_OPTS).httpSend(event, payload, { timeout: SEND_TIMEOUT_MS });
    return r.success;
  } catch {
    return false; // offline, timeout, 4xx/5xx, payload ne-clonabil: niciodată excepție spre UI
  }
}

// --- starea pentru pastilă ---
const subStates = new Map<object, LinkStatus>();
const active = new Set<Subscription>();
const listeners = new Set<(s: LinkStatus) => void>();
let lastSendOk: boolean | null = null;
let sendFails = 0;
let emitted: LinkStatus | null = null;

function subStatus(): LinkStatus | null {
  if (!subStates.size) return null;
  const all = [...subStates.values()];
  return all.includes("live") ? "live" : all.includes("connecting") ? "connecting" : "offline";
}

export function realtimeStatus(): LinkStatus {
  return combineStatus({ available: sb !== null, online: isOnline(), sub: subStatus(), lastSendOk, sendFails });
}

function emit() {
  const s = realtimeStatus();
  if (s === emitted) return;
  emitted = s;
  for (const l of [...listeners]) safe(() => l(s));
}

/** Primește starea acum și la fiecare schimbare. Întoarce funcția de dezabonare. */
export function onRealtimeStatus(cb: (s: LinkStatus) => void): () => void {
  wireGlobal();
  listeners.add(cb);
  const now = realtimeStatus();
  emitted = now;
  safe(() => cb(now));
  return () => {
    listeners.delete(cb);
  };
}

const canSend = () => !sb || isOnline(); // BroadcastChannel merge și fără rețea

// Doar scorurile decid „live pe ecranul mare”: sunt semnul că telefonul chiar ajunge la /stage.
const scoreSender = createLatestSender<MoshBroadcast>((p) => rawSend(MOSH, EV_SCORE, p), {
  online: canSend,
  onResult: (ok) => {
    lastSendOk = ok;
    sendFails = ok ? 0 : sendFails + 1;
    emit();
  },
});
const nowSender = createLatestSender<NowPlaying>((p) => rawSend(STAGE, EV_NOW, p), { online: canSend });

// Revenit online / tab vizibil din nou (iOS oprește JS-ul în fundal): reabonare imediată + trimitem ce așteaptă.
let wired = false;
function wireGlobal() {
  if (wired || typeof window === "undefined" || typeof document === "undefined") return;
  wired = true;
  const wake = () => {
    for (const s of active) s.kick();
    scoreSender.flush();
    nowSender.flush();
    emit();
  };
  window.addEventListener("online", wake);
  window.addEventListener("offline", emit);
  window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") wake();
  });
}

function listen<T>(topic: string, event: string, cb: (p: T) => void): () => void {
  if (!env) {
    const bc = local(topic);
    if (!bc) return () => {};
    const h = (m: MessageEvent) => {
      if (m.data?.event === event) safe(() => cb(m.data.payload as T));
    };
    bc.addEventListener("message", h);
    return () => bc.removeEventListener("message", h);
  }
  wireGlobal();
  const key = {};
  let alive = true;
  const sub = subscribeWithRetry(
    env,
    topic,
    event,
    (p) => cb(p as T),
    (s) => {
      if (!alive) return;
      subStates.set(key, s);
      emit();
    },
  );
  active.add(sub);
  return () => {
    alive = false;
    active.delete(sub);
    subStates.delete(key);
    sub.stop();
    emit();
  };
}

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Nu aruncă niciodată. true = a ajuns; false = eșuat sau înlocuit de un scor mai nou înainte să plece. */
// Codul unui crew e cheia de citire a datelor lui (crew_get), deci nu pleacă pe broadcast (îl văd toți abonații):
// trimitem un id de grup = primii 4 octeți din sha256(cod), în hex. Același crew → același id pe toate telefoanele.
const groupIds = new Map<string, Promise<string | null>>();
function crewGroupId(code: string): Promise<string | null> {
  let g = groupIds.get(code);
  if (!g) {
    const subtle = globalThis.crypto?.subtle;
    g = subtle
      ? subtle
          .digest("SHA-256", new TextEncoder().encode(code))
          .then((d) => [...new Uint8Array(d)].slice(0, 4).map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase())
          .catch(() => null)
      : Promise.resolve(null);
    groupIds.set(code, g);
  }
  return g;
}

export function publishScore(p: MoshBroadcast): Promise<boolean> {
  wireGlobal();
  if (!p.crew) return scoreSender.push(p);
  const { code, name } = p.crew;
  return crewGroupId(code).then((id) =>
    // fără sha256 (context nesigur): intră solo, niciodată cu codul în clar
    // crew fără nume: myCrews() dă codul pe post de nume → nu-l trimitem nici acolo
    scoreSender.push({ ...p, crew: id ? { code: id, name: name === code ? "" : name } : null }),
  );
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
      // bătălia de crew: doar dacă telefonul a trimis o etichetă; invalidă → null (intră solo)
      ...(p.crew !== undefined ? { crew: cleanCrewTag(p.crew) } : {}),
    });
  });
}

export function publishNowPlaying(p: NowPlaying): Promise<boolean> {
  wireGlobal();
  return nowSender.push(p);
}

export function onNowPlaying(cb: (p: NowPlaying) => void): () => void {
  return listen<NowPlaying>(STAGE, EV_NOW, (p) => {
    if (!p || typeof p.title !== "string") return;
    cb({ artist: String(p.artist ?? ""), title: p.title, startedAt: Number(p.startedAt) || Date.now() });
  });
}
