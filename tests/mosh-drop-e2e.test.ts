// THE DROP (F1): operatorul (lib/mosh/dropOperator.ts) și N telefoane (lib/mosh/dropPhone.ts) legate printr-un
// „Supabase” fals, cu latență de rețea. Verifică înțelegerea dintre ele: jitter-ul rezultatelor (0–3 s) + rețeaua
// încap în așteptarea proiectorului (RESULT_GRACE_MS), fiecare telefon primește locul, iar R + D nu lasă telefoanele
// blocate pe drop-ul oprit. Totul determinist (ceas fals, jitter fix).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanCue, cleanResult, cleanSummary, type DropCue, type DropResult, type DropSummary } from "@/lib/mosh/drop";
import { createDropPhone, type DropPhone, type DropPhoneDeps } from "@/lib/mosh/dropPhone";
import { createDropOperator, type DropOperator, type OperatorDeps } from "@/lib/mosh/dropOperator";

const T0 = 10_000_000;
const OP_RTT = 150; // laptopul ↔ server, dus-întors

type Phone = { p: DropPhone; st: { mag: number }; stop: () => void };

function world(latencies: number[], jitter: number) {
  const cues = new Set<(c: DropCue) => void>();
  const sums = new Set<(s: DropSummary) => void>();
  const results = new Set<(r: DropResult) => void>();
  const sent: DropCue[] = [];
  const store: { v: string | null } = { v: null };
  // serverul primește trimiterea la jumătatea drumului și o livrează fiecărui telefon după latența lui
  const fanOut = <T,>(subs: Set<(x: T) => void>, x: T) => {
    for (const [i, cb] of [...subs].entries()) setTimeout(() => cb(x), latencies[i] ?? 0);
  };
  const opDeps: OperatorDeps = {
    publishDrop: async (c) => {
      sent.push(c);
      setTimeout(() => {
        const clean = cleanCue({ ...c });
        if (clean) fanOut(cues, clean);
      }, OP_RTT / 2);
      await new Promise((r) => setTimeout(r, OP_RTT));
      return true;
    },
    publishSummary: async (s) => {
      setTimeout(() => {
        const clean = cleanSummary(s);
        if (clean) fanOut(sums, clean);
      }, OP_RTT / 2);
      return true;
    },
    onResults: (cb) => (results.add(cb), () => results.delete(cb)),
    now: () => Date.now(),
    setTimer: (fn, ms) => setTimeout(fn, ms),
    clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
    random: Math.random,
    qa: () => false,
    load: () => store.v,
    save: (v) => void (store.v = v),
    clear: () => void (store.v = null),
  };
  const op: DropOperator = createDropOperator(opDeps);
  const opStop = op.start();
  const phones: Phone[] = latencies.map((lat, i) => {
    let motion: ((t: number, m: number) => void) | null = null;
    const st = { mag: 0.2 };
    const deps: DropPhoneDeps = {
      onCue: (cb) => (cues.add(cb), () => cues.delete(cb)),
      onSummary: (cb) => (sums.add(cb), () => sums.delete(cb)),
      onHidden: () => () => {},
      publishResult: async (r) => {
        setTimeout(() => {
          const clean = cleanResult(r);
          if (clean) for (const cb of [...results]) cb(clean);
        }, lat);
        return true;
      },
      listenMotion: (cb) => {
        motion = cb;
        return () => {
          if (motion === cb) motion = null;
        };
      },
      requestMotion: () => null,
      now: () => Date.now(),
      wallNow: () => Date.now(),
      setTimer: (fn, ms) => setTimeout(fn, ms),
      clearTimer: (t) => clearTimeout(t as ReturnType<typeof setTimeout>),
      random: () => jitter,
      deviceId: () => `dev${i}`,
      nickname: () => `P${i}`,
      isQA: () => false,
      cue: () => {},
    };
    const p = createDropPhone(deps);
    const stop = p.start();
    const feed = setInterval(() => motion?.(Date.now(), st.mag), 16); // telefon în pit: senzorul merge deja
    return { p, st, stop: () => (clearInterval(feed), stop()) };
  });
  return { op, phones, sent, stopAll: () => (opStop(), phones.forEach((x) => x.stop())) };
}

/** Toată lumea sare ~2 s, cu `mags[i]`, începând la `fromMs` după apăsarea DROP. */
async function jumpAt(phones: Phone[], fromMs: number, mags: number[]) {
  await vi.advanceTimersByTimeAsync(fromMs - (Date.now() - T0));
  phones.forEach((x, i) => (x.st.mag = mags[i] ?? 25));
  await vi.advanceTimersByTimeAsync(2000);
  phones.forEach((x) => (x.st.mag = 0.2));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe("operator + telefoane, cap la cap", () => {
  it("jitter maxim (≈3 s) și până la 700 ms de rețea: toate rezultatele ajung, fiecare telefon își află locul", async () => {
    const w = world([50, 200, 450, 700], 0.999);
    w.op.fire(10_000);
    await jumpAt(w.phones, 10_000 + 900, [25, 14, 25, 9]);
    await vi.advanceTimersByTimeAsync(30_000);
    const v = w.op.getSnapshot();
    expect(v.k).toBe("result");
    if (v.k !== "result") return;
    expect(v.summary.phones).toBe(4);
    expect(v.summary.top.map((t) => t.nickname)).toHaveLength(3);
    const places = w.phones.map((x) => x.p.getSnapshot().place);
    expect(places.every((p) => p !== null && p.of === 4)).toBe(true);
    // locul fiecăruia se potrivește cu scorurile sălii
    for (const [i, x] of w.phones.entries()) {
      const s = x.p.getSnapshot();
      expect(s.outcome?.score).toBeGreaterThanOrEqual(0);
      expect(places[i]!.place).toBe(1 + v.summary.scores.filter((sc) => sc > s.outcome!.score).length);
    }
    w.stopAll();
  });

  it("R în timpul numărătorii, apoi D: telefoanele trec pe drop-ul nou și sunt numărate în el", async () => {
    const w = world([80, 160, 240], 0.5);
    w.op.fire(10_000);
    await vi.advanceTimersByTimeAsync(2500);
    expect(w.phones.map((x) => x.p.getSnapshot().id)).toEqual([w.sent[0].id, w.sent[0].id, w.sent[0].id]);
    w.op.reset();
    w.op.fire(3000);
    const second = w.sent.at(-1)!;
    expect(second.replaces).toBe(w.sent[0].id);
    await vi.advanceTimersByTimeAsync(1000);
    expect(w.phones.map((x) => x.p.getSnapshot().id)).toEqual([second.id, second.id, second.id]);
    await vi.advanceTimersByTimeAsync(30_000);
    const v = w.op.getSnapshot();
    expect(v).toMatchObject({ k: "result", id: second.id, summary: { phones: 3 } });
    w.stopAll();
  });
});
