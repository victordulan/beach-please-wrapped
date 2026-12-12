// AI1 / e2e W3: pe un telefon „rece”, răspunsul AI vine în 4,0–4,9 s, iar demo-ul aștepta doar 4 s.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_AI_TTL_MS, DEMO_AI_WAIT_MS, demoAI } from "@/lib/demoAI";

function mem() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    m,
  };
}
const later = <T,>(ms: number, v: T) => new Promise<T>((r) => setTimeout(() => r(v), ms));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("demoAI", () => {
  it("waits long enough for a cold AI answer (4.9 s) behind the generating screen", async () => {
    const s = mem();
    const p = demoAI("k", () => later(4900, { persona: "x" }), { storage: s, now: () => 0 });
    await vi.advanceTimersByTimeAsync(4900);
    await expect(p).resolves.toEqual({ persona: "x" });
    expect(DEMO_AI_WAIT_MS).toBeGreaterThanOrEqual(8000);
  });

  it("falls back (null) after the budget, and still caches the late answer for the next run", async () => {
    const s = mem();
    const p = demoAI("k", () => later(DEMO_AI_WAIT_MS + 2000, { v: 1 }), { storage: s, now: () => 0 });
    await vi.advanceTimersByTimeAsync(DEMO_AI_WAIT_MS);
    await expect(p).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(2000);
    const fetcher = vi.fn();
    await expect(demoAI("k", fetcher, { storage: s, now: () => 1000 })).resolves.toEqual({ v: 1 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("AI failure (null or rejected): the local fallback wins right away, no 9 s wait", async () => {
    const t0 = Date.now();
    await expect(demoAI("k", () => Promise.resolve(null), { storage: mem() })).resolves.toBeNull();
    await expect(demoAI("k", () => Promise.reject(new Error("net")), { storage: mem() })).resolves.toBeNull();
    expect(Date.now() - t0).toBe(0);
  });

  it("cache lasts 36 h (Saturday-evening rehearsal covers the Sunday 11:00 pitch), then refetches", async () => {
    const s = mem();
    s.setItem("k", JSON.stringify({ at: 0, v: { old: true } }));
    const f = vi.fn(() => Promise.resolve({ fresh: true }));
    await expect(demoAI("k", f, { storage: s, now: () => DEMO_AI_TTL_MS - 1 })).resolves.toEqual({ old: true });
    expect(DEMO_AI_TTL_MS).toBe(36 * 3600_000);
    await expect(demoAI("k", f, { storage: s, now: () => DEMO_AI_TTL_MS + 1 })).resolves.toEqual({ fresh: true });
  });

  it("broken storage never breaks the demo", async () => {
    const bad = { getItem: () => { throw new Error("private"); }, setItem: () => { throw new Error("full"); } };
    await expect(demoAI("k", () => Promise.resolve({ ok: 1 }), { storage: bad })).resolves.toEqual({ ok: 1 });
  });
});
