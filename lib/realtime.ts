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
import { ledgerBroadcast } from "@/lib/ledger";
import {
  cleanResult,
  cueWire,
  type DropCue,
  type DropResult,
  type DropSummary,
  parseDropMessage,
  summaryWire,
} from "@/lib/mosh/drop";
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
import { observeScore } from "@/lib/songHeat";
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
// ascultarea pe același topic împart obiectul. De aceea listen() ține o singură abonare per topic+eveniment
// și o împarte între toți ascultătorii din pagină (ex. /stage + overlay-ul B), cu numărătoare (M1).
// Un topic are un singur eveniment ascultat (mosh → score, stage → now_playing).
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
    ledgerBroadcast(topic, payload, sb !== null); // F11: lista locală «Ce a plecat», mascată; nu aruncă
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

// Abonările împărțite: un subscribeWithRetry per topic+eveniment, oprit doar când pleacă ultimul ascultător.
type Shared = { sub: Subscription | null; key: object; handlers: Set<(p: unknown) => void> };
const shared = new Map<string, Shared>();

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
  const id = `${topic}\u0000${event}`;
  let entry = shared.get(id);
  if (!entry) {
    const e: Shared = { sub: null, key: {}, handlers: new Set() };
    shared.set(id, e); // înainte de abonare: starea inițială vine sincron
    e.sub = subscribeWithRetry(
      env,
      topic,
      event,
      (p) => {
        for (const h of [...e.handlers]) safe(() => h(p));
      },
      (st) => {
        if (shared.get(id) !== e) return;
        subStates.set(e.key, st);
        emit();
      },
    );
    active.add(e.sub);
    entry = e;
  }
  const e = entry;
  const h = (p: unknown) => cb(p as T);
  e.handlers.add(h);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    e.handlers.delete(h);
    if (e.handlers.size) return; // mai ascultă cineva: abonarea rămâne
    if (shared.get(id) === e) shared.delete(id);
    if (e.sub) {
      active.delete(e.sub);
      e.sub.stop();
    }
    subStates.delete(e.key);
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
  observeScore(p.score); // F4 Song Heat (lib/songHeat.ts): sincron, nu aruncă, nu întârzie scorul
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

// „Ce cântă acum” vine pe un topic public: îl tratăm ca text străin (AI2). Fără caractere de control sau
// invizibile (inclusiv inversările bidi), fără etichete HTML, spații strânse, cel mult 80 de caractere.
const NOW_MAX = 80;
// ReDoS: topicul e public, deci un text uriaș putea bloca toate telefoanele de pe /mosh. Regex-urile rulează doar pe primele 1000 de caractere.
const RAW_MAX = 1000;
const INVISIBLE = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g;
function cleanSongText(raw: string): string {
  const t = raw
    .slice(0, RAW_MAX)
    .replace(/\s+/g, " ") // rânduri noi / tab-uri → spațiu, ca să nu lipim cuvintele
    .replace(INVISIBLE, "")
    .replace(/<\/?[a-z!][^<>]*>/gi, "")
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(t).slice(0, NOW_MAX).join("").trim();
}

/** null = operatorul a oprit melodia: pleacă „oprit” (titlu gol), ca telefoanele s-o șteargă (M3). */
export function publishNowPlaying(p: NowPlaying | null): Promise<boolean> {
  wireGlobal();
  return nowSender.push(p ?? { artist: "", title: "", startedAt: Date.now() });
}

/** Primește melodia validată, sau null când s-a oprit (payload null sau titlu gol după curățare). */
export function onNowPlaying(cb: (p: NowPlaying | null) => void): () => void {
  return listen<NowPlaying | null>(STAGE, EV_NOW, (p) => {
    if (p === null || p === undefined) return cb(null);
    if (typeof p !== "object" || typeof p.title !== "string") return;
    if (p.artist !== undefined && p.artist !== null && typeof p.artist !== "string") return;
    const title = cleanSongText(p.title);
    if (!title) return cb(null);
    const at = Number(p.startedAt);
    cb({ artist: cleanSongText(p.artist ?? ""), title, startedAt: Number.isFinite(at) && at > 0 ? at : Date.now() });
  });
}

// ——— THE DROP (F1) ———
// Operatorul (/drop) → telefoanele de pe /mosh: topicul `drop`, cu UN singur eveniment (`drop`) pentru cue și pentru
// rezultatul sălii, deosebite prin `kind` (lib/mosh/drop.ts). De ce nu `stage`: listen() împarte abonarea per
// topic+eveniment, dar supabase.channel() întoarce același canal pentru același topic. Un al doilea eveniment pe `stage`
// ar fi stat pe canalul lui „ce cântă acum”: al doilea subscribe() nu face nimic (fără stări, fără reabonare), iar primul
// care pleacă închide canalul celuilalt. Pe topicul lui, drop-ul nu poate strica melodia de pe /mosh.
// Telefoanele → /drop: topicul `drop_res` (telefoanele nu-l ascultă; pe /drop nu se amestecă cu scorurile de pe `mosh`).
// Nimic de aici nu atinge lastSendOk / sendFails: pastila din pit rămâne legată doar de scoruri.
const DROP = "drop";
const DROP_RES = "drop_res";
const EV_DROP = "drop";
const EV_DROP_RESULT = "drop_result";

/** Fiecare apel pleacă (retrimiterea operatorului nu se înghite, ca la scoruri). Nu aruncă niciodată. */
export function publishDrop(c: DropCue): Promise<boolean> {
  return rawSend(DROP, EV_DROP, cueWire(c));
}

/** Cue-ul validat (topic public): id, timpi limitați, sponsor doar ca id. */
export function onDrop(cb: (c: DropCue) => void): () => void {
  return listen<unknown>(DROP, EV_DROP, (p) => {
    const m = parseDropMessage(p);
    if (m?.kind === "cue") cb(m.cue);
  });
}

/** Rezultatul sălii: o singură dată pe drop, de pe /drop. */
export function publishDropSummary(s: DropSummary): Promise<boolean> {
  return rawSend(DROP, EV_DROP, summaryWire(s));
}

export function onDropSummary(cb: (s: DropSummary) => void): () => void {
  return listen<unknown>(DROP, EV_DROP, (p) => {
    const m = parseDropMessage(p);
    if (m?.kind === "summary") cb(m.summary);
  });
}

/** Telefonul: o singură trimitere pe drop, după jitter-ul de 0–3 s (lib/mosh/dropPhone.ts). */
export function publishDropResult(r: DropResult): Promise<boolean> {
  return rawSend(DROP_RES, EV_DROP_RESULT, r);
}

/** /drop: rezultatele validate, cu porecla curățată ca pe /stage. */
export function onDropResults(cb: (r: DropResult) => void): () => void {
  return listen<unknown>(DROP_RES, EV_DROP_RESULT, (p) => {
    const r = cleanResult(p);
    if (r) cb(r);
  });
}
