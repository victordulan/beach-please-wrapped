// track() trimite prin rpc('track_event') (supabase/hardening.sql: tip și ref validate, limite pe ref și pe IP).
// Cât timp funcția lipsește (SQL nerulat: PGRST202 / HTTP 404), cade pe insert-ul direct de dinainte.
// Orice altă eroare: nimic (nu ocolim serverul). track() nu aruncă niciodată.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null; status?: number };
const OK: RpcResult = { data: null, error: null, status: 204 };
const MISSING: RpcResult = {
  data: null,
  error: { code: "PGRST202", message: "Could not find the function public.track_event(p_ref, p_type) in the schema cache" },
  status: 404,
};

const rpc = vi.fn<(fn: string, args?: Record<string, unknown>) => Promise<RpcResult>>(() => Promise.resolve(OK));
const insert = vi.fn<(row: Record<string, unknown>) => Promise<{ error: unknown }>>(() => Promise.resolve({ error: null }));
const select = vi.fn<(cols?: string) => Promise<{ data: unknown[] | null; error: unknown }>>(() =>
  Promise.resolve({ data: [], error: null }),
);
vi.mock("@/lib/supabase", () => ({
  supabase: {
    rpc: (fn: string, args?: Record<string, unknown>) => rpc(fn, args),
    from: () => ({ insert, select }),
  },
}));

import { eventCountsStatus, track } from "@/lib/events";

/** Lasă să se termine lanțul de promisiuni din track() (mock-urile răspund imediat). */
const flush = () => new Promise((r) => setTimeout(r, 0));

function stubBrowser(search = "", stored: Record<string, string> = {}) {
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
  rpc.mockClear();
  insert.mockClear();
  select.mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe("track() prin rpc('track_event')", () => {
  it("rpc reușit → fără insert direct", async () => {
    stubBrowser();
    track("mosh_join", "abc");
    await flush();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("track_event", { p_type: "mosh_join", p_ref: "abc" });
    expect(insert).not.toHaveBeenCalled();
  });

  it("funcția lipsește (PGRST202, SQL nerulat) → insert direct, ca înainte", async () => {
    stubBrowser();
    rpc.mockResolvedValueOnce(MISSING);
    track("story_shared", "abc");
    await flush();
    expect(insert).toHaveBeenCalledWith({ type: "story_shared", ref: "abc" });
  });

  it("HTTP 404 fără cod → tot insert direct", async () => {
    stubBrowser();
    rpc.mockResolvedValueOnce({ data: null, error: { message: "Not Found" }, status: 404 });
    track("presale_click", "abc");
    await flush();
    expect(insert).toHaveBeenCalledWith({ type: "presale_click", ref: "abc" });
  });

  it("alte erori (permisiuni, server, rețea) → fără insert: nu ocolim serverul", async () => {
    stubBrowser();
    rpc.mockResolvedValueOnce({ data: null, error: { code: "42501", message: "permission denied" }, status: 401 });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "PGRST002", message: "schema cache" }, status: 503 });
    rpc.mockResolvedValueOnce({ data: null, error: { code: "", message: "TypeError: fetch failed" }, status: 0 });
    track("mosh_join", "a");
    track("mosh_join", "b");
    track("mosh_join", "c");
    await flush();
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(insert).not.toHaveBeenCalled();
  });

  it("modul QA → nu pleacă nimic, nici rpc, nici insert", async () => {
    stubBrowser("?qa");
    track("wrapped_generated", "abc");
    stubBrowser("", { "bpw.qa": "1" });
    track("mosh_join", "abc");
    await flush();
    expect(rpc).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("ref lung → tăiat la 32 de caractere; fără ref → id-ul dispozitivului", () => {
    stubBrowser("", { "bpw.deviceId": "dev12345" });
    track("presale_click", "x".repeat(40));
    track("presale_click");
    expect(rpc.mock.calls[0][1]).toEqual({ p_type: "presale_click", p_ref: "x".repeat(32) });
    expect(rpc.mock.calls[1][1]).toEqual({ p_type: "presale_click", p_ref: "dev12345" });
  });

  it("nu aruncă niciodată: rpc respins, rpc care aruncă, insert respins, localStorage blocat", async () => {
    stubBrowser();
    rpc.mockRejectedValueOnce(new Error("offline"));
    expect(() => track("mosh_join", "a")).not.toThrow();
    rpc.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    expect(() => track("mosh_join", "b")).not.toThrow();
    rpc.mockResolvedValueOnce(MISSING);
    insert.mockRejectedValueOnce(new Error("offline"));
    expect(() => track("mosh_join", "c")).not.toThrow();
    // Safari cu stocarea blocată: orice acces la localStorage aruncă
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("SecurityError");
      },
      removeItem: () => {
        throw new Error("SecurityError");
      },
    });
    expect(() => track("mosh_join")).not.toThrow();
    await flush(); // o respingere neprinsă ar pica testul (Vitest raportează unhandled rejections)
    expect(insert).toHaveBeenCalledTimes(1); // doar fallback-ul de la „c”
  });
});

describe("eventCountsStatus și n_demo", () => {
  it("cere toate coloanele: n_demo (după hardening.sql) trece mai departe", async () => {
    select.mockResolvedValueOnce({
      data: [{ type: "wrapped_generated", n: 10, unique_refs: 6, n_24h: 10, n_demo: 4 }],
      error: null,
    });
    const r = await eventCountsStatus();
    expect(select).toHaveBeenCalledWith("*");
    expect(r.ok).toBe(true);
    expect(r.counts.wrapped_generated?.n).toBe(10);
    expect(r.counts.wrapped_generated?.n_demo).toBe(4);
  });

  it("view-ul vechi, fără n_demo → merge la fel, n_demo lipsește", async () => {
    select.mockResolvedValueOnce({ data: [{ type: "mosh_join", n: 3, unique_refs: 2, n_24h: 3 }], error: null });
    const r = await eventCountsStatus();
    expect(r.ok).toBe(true);
    expect(r.counts.mosh_join?.n).toBe(3);
    expect(r.counts.mosh_join?.n_demo).toBeUndefined();
  });
});
