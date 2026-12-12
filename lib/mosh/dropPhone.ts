// THE DROP (F1): controlerul de pe telefon. Fără React și fără browser: totul vine prin `deps`
// (components/drop/browserDeps.ts leagă senzorul, rețeaua și ceasul; testele leagă variante false).
//
// Drumul unui drop pe telefon:
//   cue acceptat (lib/mosh/drop.ts acceptCue) → „probing”: ascultăm senzorul ~300 ms.
//     - vin eșantioane (Android; iOS cu permisiunea dată deja în pagină, ex. din pit) → „armed”, fără niciun tap;
//     - nu vin → „need-tap”: butonul „Intră în drop”. join() cere permisiunea SINCRON (gestul iOS) → „asking” → „armed” / „denied”.
//   armed: bip/vibrație la 3, 2, 1 și GO; scorul (aceeași scară ca pit-ul) și reflexul (primul eșantion ≥ 60) se măsoară
//   cu senzorul propriu, față de GO-ul acestui telefon. La final: UN singur rezultat, după 0–3 s de jitter.
// Ce NU face: nu atinge recordul, sesiunea sau evenimentele din pit (nimic numărat de două ori).
// Ieșirea din pagină / „Renunț” înainte de final: nu trimite nimic.

import {
  acceptCue,
  type ActiveDrop,
  dropCount,
  type DropCue,
  type DropMemory,
  type DropResult,
  dropStage,
  type DropStage,
  type DropSummary,
  EARLY_MS,
  EMPTY_DROP_MEMORY,
  GO_MS,
  JOIN_CUTOFF_MS,
  peakInWindow,
  placeOf,
  PROBE_MS,
  reactionMs,
  RESULT_SHOW_MS,
  resultJitterMs,
  ROOM_WAIT_MS,
} from "@/lib/mosh/drop";
import { smooth, windowScore } from "@/lib/mosh/score";

export type DropArm = "idle" | "probing" | "need-tap" | "asking" | "armed" | "denied";
export type DropOutcome = { score: number; reactionMs: number | null; late: boolean };
export type DropSent = "waiting" | "sent" | "failed" | null;

/** Ce desenează stratul de drop. Același obiect cât timp nu se schimbă nimic (useSyncExternalStore). */
export type DropView = {
  visible: boolean;
  id: string | null;
  sponsorId: string | null;
  qa: boolean;
  stage: DropStage | null;
  /** secunde până la GO (anunț, 3-2-1) sau rămase din fereastră (măsurare); altfel 0 */
  count: number;
  arm: DropArm;
  canJoin: boolean;
  /** a intrat după GO: reflexul nu se măsoară */
  late: boolean;
  /** scorul live din fereastră (doar telefonul intrat) */
  score: number;
  /** id-ul drop-ului după GO: interfața face flash-ul o singură dată pe id */
  flash: string | null;
  finished: boolean;
  /** a ieșit din pagină în mijlocul drop-ului: nimic trimis */
  abandoned: boolean;
  /** null după final = n-am prins mișcare (sau a ieșit) */
  outcome: DropOutcome | null;
  sent: DropSent;
  summary: DropSummary | null;
  place: { place: number; of: number } | null;
  /** rezultatul sălii n-a venit la timp */
  noRoom: boolean;
};

export const EMPTY_DROP_VIEW: DropView = {
  visible: false,
  id: null,
  sponsorId: null,
  qa: false,
  stage: null,
  count: 0,
  arm: "idle",
  canJoin: false,
  late: false,
  score: 0,
  flash: null,
  finished: false,
  abandoned: false,
  outcome: null,
  sent: null,
  summary: null,
  place: null,
  noRoom: false,
};

export type DropPhoneDeps = {
  onCue(cb: (c: DropCue) => void): () => void;
  onSummary(cb: (s: DropSummary) => void): () => void;
  /** pagina ascunsă (ecran blocat, altă aplicație) */
  onHidden(cb: () => void): () => void;
  publishResult(r: DropResult): Promise<boolean>;
  /** senzorul propriu: (t pe ceasul lui now(), magnitudinea liniară în m/s²) → funcția de oprire */
  listenMotion(cb: (t: number, m: number) => void): () => void;
  /** iOS: promisiunea lui DeviceMotionEvent.requestPermission (true = „Permite”); null = nu e nevoie de permisiune */
  requestMotion(): Promise<boolean> | null;
  /** ceas monoton (performance.now()) */
  now(): number;
  /** ceasul de perete (Date.now()), doar pentru cue-urile întârziate */
  wallNow(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(t: unknown): void;
  random(): number;
  deviceId(): string;
  nickname(): string;
  isQA(): boolean;
  /** bip / vibrație la 3, 2, 1 („tick”) și la GO („go”) */
  cue(kind: "tick" | "go"): void;
};

export type DropPhone = {
  /** Se abonează (o singură dată); întoarce oprirea. */
  start(): () => void;
  subscribe(cb: () => void): () => void;
  getSnapshot(): DropView;
  /** Din click-ul „Intră în drop”: cere permisiunea senzorului în același tick (iOS). */
  join(): void;
  /** „Renunț” / „Înapoi”: înainte de final nu trimite nimic; după final, rezultatul pleacă oricum. */
  close(): void;
};

const TICK_MS = 100; // scorul se calculează ca în pit: 10 Hz, fereastră de 1 s, netezit
const SCORE_WINDOW_MS = 1000;
const WARMUP_MS = 1000; // scorul pornește cu 1 s înainte de GO, ca netezirea să fie caldă la zero
const MAX_SAMPLES = 6000; // ~30 s la 200 Hz: plafon de memorie pentru senzorii foarte rapizi
const BEAT_GRACE_MS = 300; // intrat la cel mult atât după începutul unei bătăi → bătaia se aude acum

type Run = {
  drop: ActiveDrop;
  cueAt: number;
  arm: Exclude<DropArm, "idle">;
  armedAt: number | null;
  late: boolean;
  offMotion: (() => void) | null;
  samples: { t: number; m: number }[];
  winStart: number;
  ticks: { t: number; score: number }[];
  shown: number;
  score: number;
  lastTick: number | null;
  lastBeat: number | null;
  measured: number;
  finished: boolean;
  abandoned: boolean;
  outcome: DropOutcome | null;
  sent: DropSent;
  summary: DropSummary | null;
  place: { place: number; of: number } | null;
  noRoom: boolean;
  hideAt: number | null;
};

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* un callback stricat nu oprește drop-ul */
  }
};

/** 3, 2, 1 înainte de GO, 0 în cele 700 ms de „SARI!”, altfel null. */
function beatAt(d: ActiveDrop, now: number): number | null {
  if (now >= d.goAt) return now < d.goAt + GO_MS ? 0 : null;
  const c = Math.ceil((d.goAt - now) / 1000);
  return c <= 3 ? c : null;
}

// Topicul `drop` e public (cheia anon e în bundle): un script ar putea înlănțui cue-uri valide și ține /mosh acoperit.
// Telefonul acceptă cel mult CUE_CAP drop-uri noi în CUE_CAP_MS; retrimiterea aceluiași id nu se numără.
// 6, nu 4: un operator care dă D la rând (~26 s pe ciclu) face cel mult 5 drop-uri în 2 minute și nu atinge plafonul.
const CUE_CAP = 6;
const CUE_CAP_MS = 120_000;

function sameView(a: DropView, b: DropView): boolean {
  for (const k of Object.keys(a) as (keyof DropView)[]) if (!Object.is(a[k], b[k])) return false;
  return true;
}

export function createDropPhone(deps: DropPhoneDeps): DropPhone {
  let mem: DropMemory = EMPTY_DROP_MEMORY;
  let accepted: number[] = []; // momentele drop-urilor noi acceptate (pentru CUE_CAP)
  let run: Run | null = null;
  let view: DropView = EMPTY_DROP_VIEW;
  let wake: unknown = null;
  const pubTimers = new Set<unknown>();
  const subs = new Set<() => void>();
  let offs: (() => void)[] | null = null; // null = oprit
  let gen = 0;

  const notify = () => {
    for (const s of [...subs]) safe(s);
  };

  function render(now: number): DropView {
    const r = run;
    if (!r) return EMPTY_DROP_VIEW;
    const d = r.drop;
    const beforeCutoff = now < d.endAt - JOIN_CUTOFF_MS;
    const visible = r.arm === "armed" ? true : r.arm === "denied" ? now < d.endAt : beforeCutoff;
    if (!visible) return EMPTY_DROP_VIEW;
    return {
      visible: true,
      id: d.id,
      sponsorId: d.sponsorId,
      qa: d.qa,
      stage: dropStage(d, now),
      count: dropCount(d, now),
      arm: r.arm,
      canJoin: !r.finished && r.arm !== "armed" && r.arm !== "asking" && beforeCutoff,
      late: r.late,
      score: r.score,
      flash: now >= d.goAt ? d.id : null,
      finished: r.finished,
      abandoned: r.abandoned,
      outcome: r.outcome,
      sent: r.sent,
      summary: r.summary,
      place: r.place,
      noRoom: r.noRoom,
    };
  }

  function emit() {
    const next = render(deps.now());
    if (sameView(next, view)) return;
    view = next;
    notify();
  }

  function stopMotion(r: Run) {
    const off = r.offMotion;
    r.offMotion = null;
    if (off) safe(off);
  }

  function startMotion(r: Run) {
    const onSample = (t: number, m: number) => {
      if (run !== r || r.finished) return;
      if (r.arm === "probing" || r.arm === "need-tap" || r.arm === "asking") {
        // vin eșantioane fără niciun prompt: senzorul merge (Android, sau iOS cu permisiunea dată deja în pagină)
        const now = deps.now();
        if (now < r.drop.endAt - JOIN_CUTOFF_MS) {
          arm(r, now, false);
          sync();
        }
        return;
      }
      if (r.arm !== "armed" || !Number.isFinite(t) || !Number.isFinite(m)) return;
      const d = r.drop;
      if (t < d.goAt - WARMUP_MS - SCORE_WINDOW_MS || t > d.endAt || r.samples.length >= MAX_SAMPLES) return;
      r.samples.push({ t, m });
      if (t >= Math.max(r.armedAt ?? t, d.goAt - EARLY_MS)) r.measured++;
    };
    try {
      r.offMotion = deps.listenMotion(onSample);
    } catch {
      r.offMotion = null;
    }
  }

  function arm(r: Run, now: number, reattach: boolean) {
    r.arm = "armed";
    r.armedAt = now;
    r.late = now >= r.drop.goAt;
    // bătaia curentă se aude doar dacă abia a început (drop-ul de 3 s: cue-ul vine fix la „3”); altfel doar următoarele
    const b = beatAt(r.drop, now);
    const beatStart = b === null ? -Infinity : r.drop.goAt - b * 1000;
    r.lastBeat = b !== null && now - beatStart < BEAT_GRACE_MS ? null : b;
    r.shown = 0;
    r.score = 0;
    r.lastTick = null;
    // iOS: după „Permite” ne abonăm din nou, ca evenimentele să curgă sigur spre ascultătorul nostru
    if (reattach || !r.offMotion) {
      stopMotion(r);
      startMotion(r);
    }
  }

  function measureTick(r: Run, now: number) {
    const from = now - SCORE_WINDOW_MS;
    while (r.winStart < r.samples.length && r.samples[r.winStart].t <= from) r.winStart++;
    const mags: number[] = [];
    for (let i = r.winStart; i < r.samples.length && r.samples[i].t <= now; i++) mags.push(r.samples[i].m);
    r.shown = smooth(r.shown, windowScore(mags));
    r.score = Math.round(r.shown);
    if (now >= r.drop.goAt) r.ticks.push({ t: now, score: r.score });
    r.lastTick = now;
  }

  function finish(r: Run, now: number) {
    r.finished = true;
    stopMotion(r);
    const d = r.drop;
    if (r.arm !== "armed" || r.measured === 0) {
      r.outcome = null; // n-am prins mișcare: nimic de trimis
      r.hideAt = now + RESULT_SHOW_MS;
      return;
    }
    const outcome: DropOutcome = {
      score: peakInWindow(r.ticks, d.goAt, d.endAt),
      reactionMs: r.late ? null : reactionMs(r.samples, d.goAt, d.endAt),
      late: r.late,
    };
    r.outcome = outcome;
    r.samples = [];
    r.winStart = 0;
    let deviceId = "";
    let nickname = "Anonim";
    safe(() => {
      deviceId = String(deps.deviceId() ?? "");
    });
    safe(() => {
      nickname = String(deps.nickname() ?? "") || "Anonim";
    });
    if (!deviceId) {
      r.sent = "failed"; // fără id de dispozitiv /drop l-ar respinge oricum
      return;
    }
    const result: DropResult = { id: d.id, deviceId, nickname, score: outcome.score, reactionMs: outcome.reactionMs };
    r.sent = "waiting";
    let jitter = 0;
    safe(() => {
      jitter = resultJitterMs(deps.random());
    });
    const t = deps.setTimer(() => {
      pubTimers.delete(t);
      publish(r, result);
    }, jitter);
    pubTimers.add(t);
  }

  function publish(r: Run, result: DropResult) {
    let p: Promise<boolean>;
    try {
      p = Promise.resolve(deps.publishResult(result));
    } catch {
      p = Promise.resolve(false);
    }
    void p
      .then(
        (ok) => ok === true,
        () => false,
      )
      .then((ok) => {
        r.sent = ok ? "sent" : "failed";
        if (run === r) emit();
      });
  }

  function endRun() {
    const r = run;
    if (!r) return;
    stopMotion(r);
    run = null;
  }

  /** Tot ce ține de ceas: probe, bătăi, scor, final, „fără sală”, ascunderea. */
  function advance(now: number) {
    const r = run;
    if (!r) return;
    const d = r.drop;
    if (r.arm === "probing" && now >= r.cueAt + PROBE_MS) r.arm = "need-tap";
    if (r.arm === "armed" && !r.finished) {
      const b = beatAt(d, now);
      if (b !== null && b !== r.lastBeat) {
        r.lastBeat = b;
        safe(() => deps.cue(b === 0 ? "go" : "tick"));
      }
      if (now >= d.goAt - WARMUP_MS && now < d.endAt && (r.lastTick === null || now - r.lastTick >= TICK_MS - 1)) {
        measureTick(r, now);
      }
    }
    if (!r.finished && r.arm === "armed" && now >= d.endAt) finish(r, now);
    if (r.finished && r.outcome && !r.summary && !r.noRoom && now >= d.endAt + ROOM_WAIT_MS) {
      r.noRoom = true;
      r.hideAt = now + RESULT_SHOW_MS;
    }
    if (r.hideAt !== null && now >= r.hideAt) return endRun();
    // cine n-a intrat: bannerul pleacă la închiderea intrărilor (spectatorii fără senzor, la final)
    if (r.arm !== "armed" && now >= (r.arm === "denied" ? d.endAt : d.endAt - JOIN_CUTOFF_MS)) endRun();
  }

  function nextWake(r: Run, now: number): number | null {
    const d = r.drop;
    let next = Infinity;
    const add = (t: number) => {
      if (t > now && t < next) next = t;
    };
    if (r.arm === "probing") add(r.cueAt + PROBE_MS);
    if (!r.finished) {
      if (now < d.goAt) add(d.goAt - (Math.ceil((d.goAt - now) / 1000) - 1) * 1000);
      add(d.goAt + GO_MS);
      if (now >= d.goAt && now < d.endAt) add(d.endAt - (Math.ceil((d.endAt - now) / 1000) - 1) * 1000);
      add(d.endAt - JOIN_CUTOFF_MS);
      add(d.endAt);
      if (r.arm === "armed") {
        add(d.goAt - WARMUP_MS);
        if (now >= d.goAt - WARMUP_MS && now < d.endAt) add((r.lastTick ?? now) + TICK_MS);
      }
    } else if (r.outcome && !r.summary && !r.noRoom) {
      add(d.endAt + ROOM_WAIT_MS);
    }
    if (r.hideAt !== null) add(r.hideAt);
    return next === Infinity ? null : next;
  }

  function schedule() {
    if (wake !== null) deps.clearTimer(wake);
    wake = null;
    const r = run;
    if (!r || offs === null) return;
    const now = deps.now();
    const next = nextWake(r, now);
    if (next === null) return;
    wake = deps.setTimer(() => {
      wake = null;
      sync();
    }, Math.max(1, Math.ceil(next - now)));
  }

  function sync() {
    advance(deps.now());
    emit();
    schedule();
  }

  function onCue(c: DropCue) {
    const now = deps.now();
    advance(now);
    let qaPhone = false;
    safe(() => {
      qaPhone = deps.isQA() === true;
    });
    let wall = 0;
    safe(() => {
      wall = deps.wallNow();
    });
    accepted = accepted.filter((t) => now - t < CUE_CAP_MS);
    if (accepted.length >= CUE_CAP && !mem.seen.includes(c.id)) {
      sync();
      return;
    }
    const res = acceptCue(mem, c, now, wall, qaPhone);
    mem = res.mem;
    if (res.active) {
      accepted.push(now);
      endRun(); // un drop vechi încă afișat (acceptCue nu lasă suprapuneri); rezultatul lui pleacă oricum
      const r: Run = {
        drop: res.active,
        cueAt: now,
        arm: "probing",
        armedAt: null,
        late: false,
        offMotion: null,
        samples: [],
        winStart: 0,
        ticks: [],
        shown: 0,
        score: 0,
        lastTick: null,
        lastBeat: null,
        measured: 0,
        finished: false,
        abandoned: false,
        outcome: null,
        sent: null,
        summary: null,
        place: null,
        noRoom: false,
        hideAt: null,
      };
      run = r;
      startMotion(r);
    }
    sync();
  }

  function onSummary(s: DropSummary) {
    const r = run;
    if (!r) return;
    const now = deps.now();
    advance(now);
    // doar după finalul acestui telefon: un „rezultat” venit în mijlocul ferestrei e fals (topic public)
    if (run === r && s.id === r.drop.id && r.finished && r.arm === "armed") {
      r.summary = s;
      r.place = r.outcome ? placeOf(s, r.outcome.score) : null;
      r.noRoom = false;
      r.hideAt = now + RESULT_SHOW_MS;
    }
    sync();
  }

  function onHidden() {
    const r = run;
    if (!r || r.finished || r.arm !== "armed") return;
    const now = deps.now();
    advance(now); // dacă fereastra s-a terminat deja, rezultatul pleacă normal
    if (run === r && !r.finished) {
      r.finished = true;
      r.abandoned = true;
      r.outcome = null;
      stopMotion(r);
      r.hideAt = now + RESULT_SHOW_MS;
    }
    sync();
  }

  function join() {
    const r = run;
    if (!r || r.finished || offs === null) return;
    const now = deps.now();
    if (r.arm === "armed" || r.arm === "asking" || now >= r.drop.endAt - JOIN_CUTOFF_MS) return;
    let p: Promise<boolean> | null = null;
    try {
      p = deps.requestMotion(); // sincron, în click: altfel iOS refuză fără să întrebe
    } catch {
      p = null;
    }
    if (!p) {
      arm(r, now, true);
      return sync();
    }
    r.arm = "asking";
    sync();
    void Promise.resolve(p)
      .then(
        (ok) => ok === true,
        () => false,
      )
      .then((ok) => {
        if (run !== r || r.finished || r.arm !== "asking") return;
        if (ok) arm(r, deps.now(), true);
        else {
          r.arm = "denied";
          stopMotion(r);
        }
        sync();
      });
  }

  function close() {
    const r = run;
    if (!r) return;
    if (!r.finished) {
      r.finished = true; // înainte de final: abandon, nimic programat de trimis
      r.abandoned = true;
    }
    endRun();
    sync();
  }

  function stop() {
    const o = offs;
    offs = null;
    for (const off of o ?? []) safe(off);
    if (wake !== null) deps.clearTimer(wake);
    wake = null;
    for (const t of pubTimers) deps.clearTimer(t);
    pubTimers.clear();
    endRun();
    mem = EMPTY_DROP_MEMORY;
    if (view !== EMPTY_DROP_VIEW) {
      view = EMPTY_DROP_VIEW;
      notify();
    }
  }

  const guard =
    <T>(fn: (x: T) => void) =>
    (x: T) =>
      safe(() => fn(x));

  return {
    start() {
      if (offs === null) {
        gen++;
        const list: (() => void)[] = [];
        offs = list;
        const sub = (fn: () => () => void) => {
          try {
            list.push(fn());
          } catch {
            /* fără realtime: drop-ul nu apare, /mosh merge ca înainte */
          }
        };
        sub(() => deps.onCue(guard(onCue)));
        sub(() => deps.onSummary(guard(onSummary)));
        sub(() => deps.onHidden(() => safe(onHidden)));
      }
      const mine = gen;
      return () => {
        if (mine === gen && offs !== null) stop();
      };
    },
    subscribe(cb) {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    getSnapshot: () => view,
    join: () => safe(join),
    close: () => safe(close),
  };
}
