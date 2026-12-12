// THE DROP (F1): controlerul operatorului (/drop), cu ceas, rețea și sessionStorage false.
// Acoperă: un singur cue + O singură retrimitere, rezultatele (doar drop-ul curent, unul per telefon),
// UN singur rezultat al sălii, R (reset), rețea picată și reîncărcarea paginii în mijlocul drop-ului.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cleanCue,
  DROP_WINDOW_MS,
  type DropCue,
  type DropResult,
  type DropSummary,
  RESULT_GRACE_MS,
  summarize,
} from "@/lib/mosh/drop";
import { createDropOperator, IDLE_OPERATOR_VIEW, type OperatorDeps } from "@/lib/mosh/dropOperator";

const T0 = 5_000_000;
const at = (ms: number) => vi.advanceTimersByTimeAsync(T0 + ms - Date.now());
const res = (id: string, deviceId: string, score: number, reactionMs: number | null = 300): DropResult => ({
  id,
  deviceId,
  nickname: `N-${deviceId}`,
  score,
  reactionMs,
});

function setup(o: { qa?: boolean; saved?: string | null; latency?: number; ok?: boolean } = {}) {
  let resultCb: ((r: DropResult) => void) | null = null;
  const offResults = vi.fn();
  const store: { v: string | null } = { v: o.saved ?? null };
  const sends: DropCue[] = [];
  const summaries: DropSummary[] = [];
  let ids = 0;
  const deps: OperatorDeps = {
    publishDrop: vi.fn((c: DropCue) => {
      sends.push(c);
      return new Promise<boolean>((done) => setTimeout(() => done(o.ok ?? true), o.latency ?? 200));
    }),
    publishSummary: vi.fn(async (s: DropSummary) => {
      summaries.push(s);
      return true;
    }),
    onResults: (cb) => ((resultCb = cb), offResults),
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
    // id-uri diferite la fiecare drop: „aaaaaaaa”, „bbbbbbbb”, …
    random: () => {
      const k = Math.floor(ids++ / 8);
      return (k % 26) / 36 + 0.001;
    },
    qa: () => !!o.qa,
    load: () => store.v,
    save: (v) => {
      store.v = v;
    },
    clear: () => {
      store.v = null;
    },
  };
  const op = createDropOperator(deps);
  const stop = op.start();
  return {
    op,
    deps,
    sends,
    summaries,
    store,
    offResults,
    stop,
    result: (r: DropResult) => resultCb?.(r),
    v: () => op.getSnapshot(),
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("D: un cue, aliniat la momentul în care a plecat", () => {
  it("cue valid (trece de cleanCue neschimbat), fără qa; proiectorul numără de la răspunsul trimiterii", async () => {
    const t = setup();
    expect(t.v()).toBe(IDLE_OPERATOR_VIEW);
    t.op.fire(10_000);
    expect(t.v()).toMatchObject({ k: "sending", goInMs: 10_000 });
    expect(t.sends).toHaveLength(1);
    const c = t.sends[0];
    expect(cleanCue(c)).toEqual(c);
    expect(c).toMatchObject({ goInMs: 10_000, windowMs: DROP_WINDOW_MS, sponsorId: "demo", sentAt: T0 });
    expect(c).not.toHaveProperty("qa");
    expect(c.id).toMatch(/^[a-z0-9]{8}$/);
    await at(200);
    expect(t.v()).toMatchObject({
      k: "run",
      id: c.id,
      goAt: T0 + 10_200,
      endAt: T0 + 20_200,
      finalizeAt: T0 + 20_200 + RESULT_GRACE_MS,
      got: 0,
      resumed: false,
    });
    t.stop();
  });

  it("modul test: cue-ul are qa: true (doar telefoanele cu ?qa îl primesc)", () => {
    const t = setup({ qa: true });
    t.op.fire(3000);
    expect(t.sends[0].qa).toBe(true);
    t.stop();
  });

  it("o a doua apăsare cât pleacă sau cât rulează drop-ul nu trimite nimic", async () => {
    const t = setup();
    t.op.fire(10_000);
    t.op.fire(10_000);
    await at(500);
    t.op.fire(3000);
    expect(t.sends).toHaveLength(1);
    t.stop();
  });
});

describe("retrimiterea: o singură dată, cu timpul rămas până la GO", () => {
  it("la ~1 s după trimitere pleacă același id, cu goInMs = cât a mai rămas minus latența", async () => {
    const t = setup();
    t.op.fire(10_000);
    await at(1199);
    expect(t.sends).toHaveLength(1);
    await at(1200);
    expect(t.sends).toHaveLength(2);
    expect(t.sends[1]).toMatchObject({ id: t.sends[0].id, goInMs: 8800, sentAt: T0 + 1200 });
    expect(cleanCue(t.sends[1])).toEqual(t.sends[1]);
    await at(40_000);
    expect(t.sends).toHaveLength(2);
    t.stop();
  });

  it("prea puțin timp rămas (drop de 3 s pe o rețea lentă) → fără retrimitere", async () => {
    const t = setup({ latency: 600 });
    t.op.fire(3000);
    await at(30_000);
    expect(t.sends).toHaveLength(1);
    t.stop();
  });
});

describe("rețeaua pică", () => {
  it("trimiterea eșuată → „failed”; se poate apăsa din nou", async () => {
    const t = setup({ ok: false });
    t.op.fire(10_000);
    await at(200);
    expect(t.v()).toEqual({ k: "failed" });
    t.op.fire(10_000);
    expect(t.sends).toHaveLength(2);
    t.stop();
  });
});

describe("rezultatele și rezultatul sălii", () => {
  it("doar drop-ul curent, un telefon = un rezultat (scorul mai mare); ținute pentru o reîncărcare", async () => {
    const t = setup();
    t.op.fire(10_000);
    await at(200);
    const id = t.sends[0].id;
    t.result(res("zzzzzzzz", "x", 99));
    expect(t.v()).toMatchObject({ k: "run", got: 0 });
    t.result(res(id, "a", 50));
    t.result(res(id, "a", 40));
    t.result(res(id, "b", 80));
    expect(t.v()).toMatchObject({ k: "run", got: 2 });
    const saved = JSON.parse(t.store.v ?? "null");
    expect(saved.results.map((r: DropResult) => [r.deviceId, r.score])).toEqual([
      ["a", 50],
      ["b", 80],
    ]);
    t.stop();
  });

  it("la final + 4,5 s: UN rezultat al sălii, pe proiector și spre telefoane; ce vine după e ignorat", async () => {
    const t = setup();
    t.op.fire(10_000);
    await at(200);
    const id = t.sends[0].id;
    const got = [res(id, "a", 91, 310), res(id, "b", 95, 420), res(id, "c", 20, null)];
    for (const r of got) t.result(r);
    await at(20_200 + RESULT_GRACE_MS - 1);
    expect(t.summaries).toHaveLength(0);
    await at(20_200 + RESULT_GRACE_MS);
    expect(t.summaries).toEqual([summarize(id, "demo", got)]);
    expect(t.v()).toEqual({ k: "result", id, qa: false, sponsorId: "demo", summary: t.summaries[0] });
    expect(t.store.v).toBeNull();
    t.result(res(id, "d", 100));
    await at(60_000);
    expect(t.summaries).toHaveLength(1);
    expect(t.v()).toMatchObject({ k: "result", summary: { phones: 3 } });
    t.stop();
  });

  it("niciun telefon: rezultatul sălii pleacă oricum, cu 0 telefoane", async () => {
    const t = setup();
    t.op.fire(3000);
    await at(30_000);
    expect(t.summaries).toHaveLength(1);
    expect(t.v()).toMatchObject({ k: "result", summary: { phones: 0, jumped: 0, top: [] } });
    t.stop();
  });

  it("după rezultat, D pornește un drop nou, cu alt id", async () => {
    const t = setup();
    t.op.fire(3000);
    await at(30_000);
    t.op.fire(3000);
    expect(t.sends.at(-1)?.id).not.toBe(t.sends[0].id);
    expect(t.v()).toMatchObject({ k: "sending" });
    t.stop();
  });
});

describe("R (reset)", () => {
  it("în mijlocul drop-ului: înapoi la început, fără rezultatul sălii, rezultatele ignorate", async () => {
    const t = setup();
    t.op.fire(10_000);
    await at(5000);
    const id = t.sends[0].id;
    t.op.reset();
    expect(t.v()).toBe(IDLE_OPERATOR_VIEW);
    expect(t.store.v).toBeNull();
    t.result(res(id, "a", 50));
    await at(60_000);
    expect(t.summaries).toHaveLength(0);
    expect(t.v()).toBe(IDLE_OPERATOR_VIEW);
    t.stop();
  });

  it("cât încă pleacă cue-ul: răspunsul întârziat nu mai pornește nimic, nici retrimiterea", async () => {
    const t = setup({ latency: 800 });
    t.op.fire(10_000);
    await at(100);
    t.op.reset();
    await at(30_000);
    expect(t.v()).toBe(IDLE_OPERATOR_VIEW);
    expect(t.sends).toHaveLength(1);
    expect(t.summaries).toHaveLength(0);
    t.stop();
  });
});

describe("R sau „N-a plecat”, apoi D: drop-ul nou îl înlocuiește pe telefoane pe cel rămas acolo", () => {
  it("R în mijlocul drop-ului, apoi D → cue-ul nou numește drop-ul oprit (replaces)", async () => {
    const t = setup();
    t.op.fire(10_000);
    await at(3000);
    expect(t.sends).toHaveLength(2); // cue-ul și retrimiterea lui
    t.op.reset();
    t.op.fire(10_000);
    expect(t.sends).toHaveLength(3);
    expect(t.sends[2].replaces).toBe(t.sends[0].id);
    expect(cleanCue(t.sends[2])).toEqual(t.sends[2]);
    await at(4200); // retrimiterea drop-ului nou îl numește la fel
    expect(t.sends[3]).toMatchObject({ id: t.sends[2].id, replaces: t.sends[0].id });
    t.stop();
  });

  it("R cât încă pleacă cue-ul, apoi D → replaces (cue-ul poate fi ajuns deja la telefoane)", async () => {
    const t = setup({ latency: 800 });
    t.op.fire(10_000);
    await at(100);
    t.op.reset();
    t.op.fire(3000);
    expect(t.sends[1].replaces).toBe(t.sends[0].id);
    t.stop();
  });

  it("trimitere eșuată (un timeout poate ajunge totuși la telefoane), apoi D → replaces", async () => {
    const t = setup({ ok: false });
    t.op.fire(10_000);
    await at(200);
    t.op.fire(10_000);
    expect(t.sends[1].replaces).toBe(t.sends[0].id);
    t.stop();
  });

  it("după rezultatul sălii (fereastra s-a terminat pe telefoane) → fără replaces", async () => {
    const t = setup();
    t.op.fire(3000);
    await at(30_000);
    t.op.fire(3000);
    expect(t.sends.at(-1)).not.toHaveProperty("replaces");
    t.stop();
  });

  it("pagina reîncărcată în mijlocul drop-ului, apoi R și D → tot replaces", async () => {
    const a = setup();
    a.op.fire(10_000);
    await at(2000);
    const saved = a.store.v;
    a.stop();
    const b = setup({ saved });
    b.op.reset();
    b.op.fire(10_000);
    expect(b.sends[0].replaces).toBe(a.sends[0].id);
    b.stop();
  });
});

describe("reîncărcarea paginii /drop în mijlocul drop-ului", () => {
  it("continuă același drop, cu rezultatele primite înainte, și trimite rezultatul sălii la timp", async () => {
    const a = setup();
    a.op.fire(10_000);
    await at(200);
    const id = a.sends[0].id;
    a.result(res(id, "a", 91, 310));
    await at(15_000);
    const saved = a.store.v;
    a.stop(); // pagina dispare (reload)
    const b = setup({ saved });
    expect(b.v()).toMatchObject({ k: "run", id, goAt: T0 + 10_200, endAt: T0 + 20_200, got: 1, resumed: true });
    expect(b.sends).toHaveLength(0); // nu mai retrimite cue-ul
    b.result(res(id, "b", 60, 500));
    await at(20_200 + RESULT_GRACE_MS);
    expect(b.summaries).toEqual([summarize(id, "demo", [res(id, "a", 91, 310), res(id, "b", 60, 500)])]);
    b.stop();
  });

  it("un drop salvat terminat demult sau stricat → începutul, iar salvarea se șterge", async () => {
    const a = setup();
    a.op.fire(3000);
    await at(1000);
    const saved = a.store.v;
    a.stop();
    await at(60_000);
    const b = setup({ saved });
    expect(b.v()).toBe(IDLE_OPERATOR_VIEW);
    expect(b.store.v).toBeNull();
    b.stop();
    const c = setup({ saved: "{nu e json" });
    expect(c.v()).toBe(IDLE_OPERATOR_VIEW);
    expect(c.store.v).toBeNull();
    c.stop();
  });
});

describe("ciclul de viață", () => {
  it("instantaneul nu se schimbă fără motiv; stop() se dezabonează și oprește timerele", async () => {
    const t = setup();
    expect(t.op.getSnapshot()).toBe(t.op.getSnapshot());
    t.op.fire(10_000);
    await at(300);
    const s = t.op.getSnapshot();
    expect(t.op.getSnapshot()).toBe(s);
    t.stop();
    expect(t.offResults).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    await at(60_000);
    expect(t.summaries).toHaveLength(0);
  });

  it("start() de două ori nu se abonează de două ori", () => {
    const t = setup();
    t.op.start();
    expect(t.offResults).not.toHaveBeenCalled();
    t.stop();
    expect(t.offResults).toHaveBeenCalledTimes(1);
  });
});
