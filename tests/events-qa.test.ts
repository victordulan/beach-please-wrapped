// Traficul de QA nu intră în cifrele de tracțiune: ?qa (o dată, ține minte în localStorage) → track() nu trimite nimic.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn(() => Promise.resolve({ error: null }));
const rpc = vi.fn((_fn: string, _args?: Record<string, unknown>) => Promise.resolve({ data: null, error: null, status: 204 }));
const select = vi.fn((): Promise<{ data: unknown[] | null; error: unknown }> => Promise.resolve({ data: [], error: null }));
vi.mock("@/lib/supabase", () => ({
  supabase: { from: () => ({ insert, select }), rpc: (fn: string, args?: Record<string, unknown>) => rpc(fn, args) },
}));

import { eventCountsStatus, isQA, qaExitHref, readQA, track } from "@/lib/events";

function stubBrowser(search: string, stored: Record<string, string> = {}) {
  const store = new Map(Object.entries(stored));
  vi.stubGlobal("location", { search });
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
  return store;
}

beforeEach(() => {
  insert.mockClear();
  rpc.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

// Evenimentul pleacă prin rpc('track_event') (tests/events-rpc.test.ts acoperă fallback-ul pe insert).
describe("track() și modul QA", () => {
  it("normal → trimite evenimentul", () => {
    stubBrowser("");
    track("mosh_join", "abc");
    expect(rpc).toHaveBeenCalledWith("track_event", { p_type: "mosh_join", p_ref: "abc" });
  });

  it("?qa în URL → nu trimite și ține minte pentru vizitele următoare", () => {
    const store = stubBrowser("?qa");
    track("wrapped_generated", "abc");
    expect(rpc).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(store.get("bpw.qa")).toBe("1");
  });

  it("bpw.qa = 1 salvat, fără ?qa → tot nu trimite", () => {
    stubBrowser("?demo", { "bpw.qa": "1" });
    track("story_shared", "abc");
    expect(rpc).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
    expect(isQA()).toBe(true);
  });

  it("?qa=0 → iese din modul QA și trimite iar", () => {
    const store = stubBrowser("?qa=0", { "bpw.qa": "1" });
    expect(isQA()).toBe(false);
    expect(store.has("bpw.qa")).toBe(false);
    track("mosh_join", "abc");
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});

describe("eventCountsStatus", () => {
  it("tabel gol (după reset) → ok, fără cifre", async () => {
    await expect(eventCountsStatus()).resolves.toEqual({ ok: true, counts: {} });
  });

  it("eroare de query → ok = false", async () => {
    select.mockResolvedValueOnce({ data: null, error: { message: "x" } });
    await expect(eventCountsStatus()).resolves.toEqual({ ok: false, counts: {} });
  });

  it("rânduri → indexate după tip", async () => {
    select.mockResolvedValueOnce({ data: [{ type: "mosh_join", n: 3, unique_refs: 2, n_24h: 3 }], error: null });
    const r = await eventCountsStatus();
    expect(r.ok).toBe(true);
    expect(r.counts.mosh_join?.n).toBe(3);
  });
});

describe("pastila „Mod test” (readQA fără efecte, link de ieșire)", () => {
  it("readQA: ?qa în URL sau bpw.qa = 1 ținut minte → activ; ?qa=0 câștigă", () => {
    expect(readQA("", null)).toBe(false);
    expect(readQA("?qa", null)).toBe(true);
    expect(readQA("?qa=1", null)).toBe(true);
    expect(readQA("?demo&qa", null)).toBe(true);
    expect(readQA("", "1")).toBe(true);
    expect(readQA("?demo", "0")).toBe(false);
    expect(readQA("?qa=0", "1")).toBe(false);
  });

  it("readQA nu scrie nimic în localStorage", () => {
    const store = stubBrowser("?qa");
    expect(readQA("?qa", null)).toBe(true);
    expect(store.size).toBe(0);
  });

  it("qaExitHref: aceeași pagină, ceilalți parametri rămân, qa=0", () => {
    expect(qaExitHref("/mosh", "")).toBe("/mosh?qa=0");
    expect(qaExitHref("/", "?qa")).toBe("/?qa=0");
    const u = new URL("https://x.test" + qaExitHref("/wrapped", "?demo&qa"));
    expect(u.pathname).toBe("/wrapped");
    expect(u.searchParams.has("demo")).toBe(true);
    expect(u.searchParams.get("qa")).toBe("0");
  });
});
