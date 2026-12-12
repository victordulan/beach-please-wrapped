// Traficul de QA nu intră în cifrele de tracțiune: ?qa (o dată, ține minte în localStorage) → track() nu trimite nimic.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const insert = vi.fn(() => Promise.resolve({ error: null }));
const select = vi.fn((): Promise<{ data: unknown[] | null; error: unknown }> => Promise.resolve({ data: [], error: null }));
vi.mock("@/lib/supabase", () => ({ supabase: { from: () => ({ insert, select }) } }));

import { eventCountsStatus, isQA, track } from "@/lib/events";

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

beforeEach(() => insert.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("track() și modul QA", () => {
  it("normal → trimite evenimentul", () => {
    stubBrowser("");
    track("mosh_join", "abc");
    expect(insert).toHaveBeenCalledWith({ type: "mosh_join", ref: "abc" });
  });

  it("?qa în URL → nu trimite și ține minte pentru vizitele următoare", () => {
    const store = stubBrowser("?qa");
    track("wrapped_generated", "abc");
    expect(insert).not.toHaveBeenCalled();
    expect(store.get("bpw.qa")).toBe("1");
  });

  it("bpw.qa = 1 salvat, fără ?qa → tot nu trimite", () => {
    stubBrowser("?demo", { "bpw.qa": "1" });
    track("story_shared", "abc");
    expect(insert).not.toHaveBeenCalled();
    expect(isQA()).toBe(true);
  });

  it("?qa=0 → iese din modul QA și trimite iar", () => {
    const store = stubBrowser("?qa=0", { "bpw.qa": "1" });
    expect(isQA()).toBe(false);
    expect(store.has("bpw.qa")).toBe(false);
    track("mosh_join", "abc");
    expect(insert).toHaveBeenCalledTimes(1);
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
