// THE DROP (F1): controlerul operatorului (/drop). Fără React și fără browser: totul vine prin `deps`
// (app/drop/page.tsx leagă realtime-ul, ceasul de perete și sessionStorage; testele leagă variante false).
//
// Un drop, pe fir: UN cue + O singură retrimitere (același id, timpul rămas), apoi câte un rezultat de la fiecare
// telefon (lib/mosh/dropPhone.ts) și, la final + RESULT_GRACE_MS, UN singur rezultat al sălii spre telefoane.
// Proiectorul numără de la momentul în care trimiterea a răspuns; fiecare telefon, de la momentul în care a primit cue-ul.
// Drop-ul în curs stă în sessionStorage (ceasul de perete): o reîncărcare a paginii îl continuă, cu rezultatele primite.
// R (sau o trimitere cu eroare) nu oprește drop-ul pe telefoane: ele îl rulează până la final și ar ignora un cue nou
// („busy”). De aceea următorul D îl numește în `replaces`, iar telefoanele trec pe drop-ul nou.

import {
  type DropCollect,
  type DropCue,
  type DropResult,
  type DropSummary,
  DROP_WINDOW_MS,
  collectResult,
  emptyCollect,
  MAX_GO_IN_MS,
  MIN_GO_IN_MS,
  newDropId,
  RESEND_AFTER_MS,
  resendGoInMs,
  RESULT_GRACE_MS,
  resumeRun,
  savedRun,
  summarize,
} from "@/lib/mosh/drop";
import { DEFAULT_SPONSOR_ID } from "@/lib/sponsor";

export type OperatorView =
  | { k: "idle" }
  | { k: "sending"; goInMs: number }
  | { k: "failed" }
  | {
      k: "run";
      id: string;
      qa: boolean;
      sponsorId: string;
      /** ceasul de perete al laptopului (Date.now()) */
      goAt: number;
      endAt: number;
      finalizeAt: number;
      /** câte telefoane au trimis rezultatul */
      got: number;
      /** continuat după o reîncărcare a paginii */
      resumed: boolean;
    }
  | { k: "result"; id: string; qa: boolean; sponsorId: string; summary: DropSummary };

export const IDLE_OPERATOR_VIEW: OperatorView = { k: "idle" };

export type OperatorDeps = {
  publishDrop(c: DropCue): Promise<boolean>;
  publishSummary(s: DropSummary): Promise<boolean>;
  onResults(cb: (r: DropResult) => void): () => void;
  /** ceasul de perete (Date.now()): supraviețuiește unei reîncărcări */
  now(): number;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(t: unknown): void;
  random(): number;
  qa(): boolean;
  load(): string | null;
  save(v: string): void;
  clear(): void;
};

export type DropOperator = {
  start(): () => void;
  subscribe(cb: () => void): () => void;
  getSnapshot(): OperatorView;
  /** D / „DROP”: pornește un drop (ignorat cât pleacă sau rulează altul). */
  fire(goInMs: number): void;
  /** R: înapoi la început; drop-ul în curs nu mai primește rezultatul sălii. */
  reset(): void;
};

type Current = {
  cue: DropCue;
  goAt: number;
  endAt: number;
  finalizeAt: number;
  latency: number;
  collect: DropCollect;
  resumed: boolean;
};

const safe = (fn: () => void) => {
  try {
    fn();
  } catch {
    /* stocare blocată, callback stricat: drop-ul merge mai departe */
  }
};

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

/** Decalajul dintre finalul drop-ului pe laptop și pe telefoane (rețea), cu toleranță. Sub RESULT_GRACE_MS. */
const LIVE_SLACK_MS = 2000;

export function createDropOperator(deps: OperatorDeps): DropOperator {
  let view: OperatorView = IDLE_OPERATOR_VIEW;
  let cur: Current | null = null;
  let token = 0; // crește la reset/stop: răspunsurile și timerele vechi nu mai pornesc nimic
  const timers = new Set<unknown>();
  const subs = new Set<() => void>();
  let off: (() => void) | null = null;
  let started = false;
  let gen = 0;
  /** Ultimul cue care poate rula încă pe telefoane (ceasul de perete): următorul D îl înlocuiește (`replaces`). */
  let live: { id: string; endAt: number } | null = null;

  function set(v: OperatorView) {
    view = v;
    for (const s of [...subs]) safe(s);
  }

  function later(fn: () => void, ms: number) {
    const t = deps.setTimer(() => {
      timers.delete(t);
      safe(fn);
    }, Math.max(0, ms));
    timers.add(t);
  }

  function clearTimers() {
    for (const t of timers) deps.clearTimer(t);
    timers.clear();
  }

  function send(c: DropCue): Promise<boolean> {
    try {
      return Promise.resolve(deps.publishDrop(c)).then(
        (ok) => ok === true,
        () => false,
      );
    } catch {
      return Promise.resolve(false);
    }
  }

  function runView(c: Current): OperatorView {
    return {
      k: "run",
      id: c.cue.id,
      qa: c.cue.qa === true,
      sponsorId: c.cue.sponsorId,
      goAt: c.goAt,
      endAt: c.endAt,
      finalizeAt: c.finalizeAt,
      got: Object.keys(c.collect.results).length,
      resumed: c.resumed,
    };
  }

  function persist(c: Current) {
    safe(() => deps.save(JSON.stringify(savedRun(c.cue, c.goAt, Object.values(c.collect.results)))));
  }

  function resend(my: number) {
    const c = cur;
    if (my !== token || !c) return;
    const now = deps.now();
    const left = resendGoInMs(c.goAt, now, c.latency);
    if (left === null) return; // prea aproape de GO: ar ajunge după zero
    void send({ ...c.cue, goInMs: left, sentAt: now });
  }

  function finalize(my: number) {
    const c = cur;
    if (my !== token || !c) return;
    cur = null;
    clearTimers();
    safe(() => deps.clear());
    const summary = summarize(c.cue.id, c.cue.sponsorId, Object.values(c.collect.results));
    set({ k: "result", id: c.cue.id, qa: c.cue.qa === true, sponsorId: c.cue.sponsorId, summary });
    try {
      void Promise.resolve(deps.publishSummary(summary)).catch(() => false); // o singură dată
    } catch {
      /* telefoanele arată „rezultatul sălii n-a ajuns” */
    }
  }

  function onResult(r: DropResult) {
    const c = cur;
    if (!c || view.k !== "run") return;
    const next = collectResult(c.collect, r);
    if (next === c.collect) return;
    c.collect = next;
    persist(c);
    set(runView(c));
  }

  function fire(goInMs: number) {
    if (view.k === "sending" || view.k === "run") return;
    const my = ++token;
    clearTimers();
    let qa = false;
    safe(() => {
      qa = deps.qa() === true;
    });
    const go = clamp(Math.round(Number.isFinite(goInMs) ? goInMs : MIN_GO_IN_MS), MIN_GO_IN_MS, MAX_GO_IN_MS);
    const t0 = deps.now();
    const replaces = live !== null && t0 < live.endAt ? live.id : null;
    const cue: DropCue = {
      id: newDropId(deps.random),
      goInMs: go,
      windowMs: DROP_WINDOW_MS,
      sponsorId: DEFAULT_SPONSOR_ID,
      sentAt: t0,
      ...(qa ? { qa: true } : {}),
      ...(replaces ? { replaces } : {}),
    };
    // de acum cue-ul poate ajunge la telefoane, chiar dacă răspunsul trimiterii întârzie sau vine cu eroare
    const mine = { id: cue.id, endAt: t0 + go + cue.windowMs + LIVE_SLACK_MS };
    live = mine;
    set({ k: "sending", goInMs: go });
    void send(cue).then((ok) => {
      if (live === mine) live = { id: cue.id, endAt: deps.now() + go + cue.windowMs + LIVE_SLACK_MS };
      if (my !== token) return; // R sau ieșire cât pleca
      if (!ok) return set({ k: "failed" });
      const sent = deps.now();
      const goAt = sent + go;
      const endAt = goAt + cue.windowMs;
      const c: Current = {
        cue,
        goAt,
        endAt,
        finalizeAt: endAt + RESULT_GRACE_MS,
        latency: Math.max(0, sent - t0),
        collect: emptyCollect(cue.id),
        resumed: false,
      };
      cur = c;
      persist(c);
      set(runView(c));
      later(() => resend(my), RESEND_AFTER_MS);
      later(() => finalize(my), c.finalizeAt - sent);
    });
  }

  function reset() {
    token++;
    cur = null;
    clearTimers();
    safe(() => deps.clear());
    if (view !== IDLE_OPERATOR_VIEW) set(IDLE_OPERATOR_VIEW);
  }

  /** Pagina reîncărcată în mijlocul unui drop: îl continuăm (fără să retrimitem cue-ul). */
  function resume() {
    if (cur || view.k !== "idle") return;
    let raw: string | null = null;
    safe(() => {
      raw = deps.load();
    });
    if (raw === null) return;
    const now = deps.now();
    const r = resumeRun(raw, now);
    if (!r) {
      safe(() => deps.clear());
      return;
    }
    const my = ++token;
    let collect = emptyCollect(r.cue.id);
    for (const x of r.results) collect = collectResult(collect, x);
    const c: Current = {
      cue: r.cue,
      goAt: now + r.goInMs,
      endAt: now + r.endInMs,
      finalizeAt: now + r.finalizeInMs,
      latency: 0,
      collect,
      resumed: true,
    };
    cur = c;
    live = { id: r.cue.id, endAt: c.endAt + LIVE_SLACK_MS };
    set(runView(c));
    later(() => finalize(my), r.finalizeInMs);
  }

  function stop() {
    started = false;
    const o = off;
    off = null;
    if (o) safe(o);
    token++;
    clearTimers();
    cur = null; // sessionStorage rămâne: reîncărcarea continuă drop-ul
    if (view !== IDLE_OPERATOR_VIEW) set(IDLE_OPERATOR_VIEW);
  }

  return {
    start() {
      if (!started) {
        started = true;
        gen++;
        try {
          off = deps.onResults((r) => safe(() => onResult(r)));
        } catch {
          off = null;
        }
        resume();
      }
      const mine = gen;
      return () => {
        if (mine === gen && started) stop();
      };
    },
    subscribe(cb) {
      subs.add(cb);
      return () => {
        subs.delete(cb);
      };
    },
    getSnapshot: () => view,
    fire: (goInMs) => safe(() => fire(goInMs)),
    reset: () => safe(reset),
  };
}
