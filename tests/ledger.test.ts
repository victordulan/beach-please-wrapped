// F11: lista „Ce a plecat de pe telefon” (lib/ledger.ts). Limitată, mascată, nu aruncă niciodată, stă doar în sessionStorage.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Fake = Storage & { map: Map<string, string> };
function fakeStorage(init: Record<string, string> = {}, opts: { throwOnSet?: boolean } = {}): Fake {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (opts.throwOnSet) throw new DOMException("full", "QuotaExceededError");
      map.set(k, String(v));
    },
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  } as Fake;
}

let ss: Fake;
const load = () => import("@/lib/ledger");

beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  ss = fakeStorage();
  vi.stubGlobal("sessionStorage", ss);
});
afterEach(() => vi.unstubAllGlobals());

const base = { dest: "supabase" as const, kind: "event" as const };

describe("record / readLedger", () => {
  it("un rând, salvat și în sessionStorage", async () => {
    const L = await load();
    L.record({ ...base, label: "x", payload: { type: "mosh_join" } });
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 1, dest: "supabase", kind: "event", label: "x", count: 1, photos: 0 });
    expect(typeof rows[0].at).toBe("number");
    expect(JSON.parse(ss.map.get(L.LEDGER_KEY)!)).toEqual(rows);
  });

  it("inel de 30: cele mai vechi pleacă primele", async () => {
    const L = await load();
    for (let i = 0; i < 50; i++) L.record({ ...base, label: `e${i}`, payload: {} });
    const rows = L.readLedger();
    expect(rows).toHaveLength(30);
    expect(rows[0].label).toBe("e20");
    expect(rows.at(-1)!.label).toBe("e49");
  });

  it("coalesce: 100 de scoruri = un rând ×100, rândul Claude rămâne", async () => {
    const L = await load();
    L.record({ dest: "claude", kind: "ai_text", label: "ai", payload: { mode: "text" } });
    for (let i = 0; i < 100; i++) L.record({ dest: "supabase", kind: "mosh", label: "m", payload: { score: i }, coalesce: true });
    const rows = L.readLedger();
    expect(rows).toHaveLength(2);
    expect(rows[0].dest).toBe("claude");
    expect(rows[1]).toMatchObject({ kind: "mosh", count: 100 });
    expect(rows[1].fields.score).toBe(99);
  });

  it("readLedger întoarce o copie", async () => {
    const L = await load();
    L.record({ ...base, label: "x", payload: {} });
    L.readLedger()[0].label = "schimbat";
    expect(L.readLedger()[0].label).toBe("x");
  });
});

describe("redact: nimic de pus pe proiector", () => {
  it("id-uri, coduri de crew, chei", async () => {
    const L = await load();
    expect(L.redact({ deviceId: "k3j9x2ab" })).toEqual({ deviceId: L.ID_MASK });
    expect(L.redact({ ref: "demo" })).toEqual({ ref: "demo" });
    expect(L.redact({ p_device: "abcdefghijkmnpqrstuvwx23" })).toEqual({ p_device: L.ID_MASK });
    expect(L.redact({ p_code: "ABC234" })).toEqual({ p_code: L.CODE_MASK });
    expect(L.redact({ crew: { code: "1A2B3C4D" } })).toEqual({ crew: { code: "sha256:1A2B3C4D" } });
    expect(L.redact({ foo: "ABC234" })).toEqual({ foo: L.CODE_MASK });
    expect(L.redact({ sets: ["KAPUSH"] })).toEqual({ sets: ["KAPUSH"] });
    expect(L.redact({ a: "eyJhbGciOiJIUzI1NiJ9.x", b: "sk-ant-abc12345678", c: "abcdefghijkmnpqrstuvwx23" })).toEqual({
      a: L.SECRET_MASK,
      b: L.SECRET_MASK,
      c: L.SECRET_MASK,
    });
  });

  it("poreclele și numele de crew nu apar în clar", async () => {
    const L = await load();
    expect(L.redact({ nickname: "Ana Pop", p_nick: "Ana", p_name: "Masa lui Ion", crew: { name: "Masa 4" } })).toEqual({
      nickname: L.NICK_MASK,
      p_nick: L.NICK_MASK,
      p_name: L.NAME_MASK,
      crew: { name: L.NAME_MASK },
    });
    expect(L.redact({ nickname: "", p_name: null })).toEqual({ nickname: "", p_name: null });
  });

  it("în lista salvată nu rămâne nimic din valorile mascate", async () => {
    const L = await load();
    L.record({
      ...base,
      label: "x",
      payload: { deviceId: "k3j9x2ab", p_code: "ABC234", k: "abcdefghijkmnpqrstuvwx23", nickname: "Ana Pop" },
    });
    const s = JSON.stringify(L.readLedger()) + ss.map.get(L.LEDGER_KEY);
    for (const bad of ["ABC234", "k3j9x2ab", "abcdefghijkmnpqrstuvwx23", "Ana Pop"]) expect(s).not.toContain(bad);
  });

  it("pozele: doar numărul, niciodată conținutul", async () => {
    const L = await load();
    L.record({ dest: "claude", kind: "ai_images", label: "p", payload: { images: ["data:image/jpeg;base64,AAAA", "BBBB"] } });
    const [row] = L.readLedger();
    expect(row.fields.images).toBe("‹2 poze›");
    expect(row.photos).toBe(2);
    const s = JSON.stringify(row);
    expect(s).not.toContain("base64");
    expect(s).not.toContain("AAAA");
  });

  it("limite: șir lung, listă lungă, adâncime, ciclu", async () => {
    const L = await load();
    const long = L.redact({ x: "a ".repeat(50_000) }) as { x: string };
    expect(long.x.length).toBeLessThanOrEqual(121);
    expect(long.x.endsWith("…")).toBe(true);
    const arr = L.redact({ sets: Array.from({ length: 500 }, (_, i) => i) }) as { sets: unknown[] };
    expect(arr.sets).toHaveLength(61);
    expect(arr.sets.at(-1)).toBe("… +440");
    type N = { n?: N };
    const deep: N = {};
    let cur = deep;
    for (let i = 0; i < 10; i++) cur = cur.n = {};
    expect(JSON.stringify(L.redact(deep))).toContain("…");
    expect(JSON.stringify(L.redact(deep)).split("n").length - 1).toBeLessThanOrEqual(5);
    const cyc: Record<string, unknown> = { a: 1 };
    cyc.self = cyc;
    expect(L.redact(cyc)).toEqual({ a: 1, self: "‹ciclu›" });
  });
});

describe("record nu aruncă niciodată", () => {
  it("payload-uri ostile", async () => {
    const L = await load();
    const cyc: Record<string, unknown> = {};
    cyc.c = cyc;
    const evil = Object.defineProperty({}, "boom", {
      enumerable: true,
      get() {
        throw new Error("x");
      },
    });
    for (const payload of [cyc, { b: BigInt(5) }, { f: () => 1 }, { s: Symbol("x") }, evil, undefined, null, 42])
      expect(() => L.record({ ...base, label: "x", payload })).not.toThrow();
    const last = L.readLedger().find((r) => "boom" in r.fields);
    expect(last?.fields.boom).toBe("‹eroare›");
    expect(L.readLedger().find((r) => "b" in r.fields)?.fields.b).toBe("5");
  });

  it("sessionStorage plin → rândul rămâne în memorie", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage({}, { throwOnSet: true }));
    const L = await load();
    expect(() => L.record({ ...base, label: "x", payload: {} })).not.toThrow();
    expect(L.readLedger()).toHaveLength(1);
  });

  it("fără sessionStorage sau cu acces care aruncă (Safari)", async () => {
    vi.stubGlobal("sessionStorage", undefined);
    let L = await load();
    expect(() => L.record({ ...base, label: "x", payload: {} })).not.toThrow();
    expect(L.readLedger()).toHaveLength(1);

    vi.resetModules();
    Object.defineProperty(globalThis, "sessionStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
    L = await load();
    expect(() => L.record({ ...base, label: "x", payload: {} })).not.toThrow();
    expect(L.readLedger()).toHaveLength(1);
    expect(() => L.clearLedger()).not.toThrow();
    // @ts-expect-error curățăm getter-ul
    delete globalThis.sessionStorage;
  });

  it("intrarea însăși stricată (fără label, kind necunoscut)", async () => {
    const L = await load();
    // @ts-expect-error intrare greșită intenționat
    expect(() => L.record(null)).not.toThrow();
    // @ts-expect-error intrare greșită intenționat
    expect(() => L.record({ dest: "x", kind: "y" })).not.toThrow();
    expect(L.readLedger()).toHaveLength(0);
  });
});

describe("ce găsim în sessionStorage", () => {
  it("gunoi → []; rândurile invalide pleacă, cele valide rămân", async () => {
    ss.map.set("bpw.ledger", "not json");
    let L = await load();
    expect(L.readLedger()).toEqual([]);

    vi.resetModules();
    ss.map.set("bpw.ledger", JSON.stringify([{ dest: "x" }]));
    L = await load();
    expect(L.readLedger()).toEqual([]);

    vi.resetModules();
    const ok = { id: 3, at: 1, dest: "claude", kind: "ai_text", label: "a", fields: { mode: "text" }, photos: 0, count: 1 };
    ss.map.set("bpw.ledger", JSON.stringify([ok, { ...ok, count: "x" }]));
    L = await load();
    expect(L.readLedger()).toEqual([ok]);
    L.record({ ...base, label: "nou", payload: {} });
    expect(L.readLedger().at(-1)!.id).toBe(4);
  });

  it("fără window (server): nu face nimic", async () => {
    vi.unstubAllGlobals();
    vi.resetModules();
    const L = await load();
    L.record({ ...base, label: "x", payload: {} });
    expect(L.readLedger()).toEqual([]);
  });
});

describe("clearLedger / onLedger", () => {
  it("golește memoria și stocarea; ascultătorii primesc semnal, erorile lor nu strică nimic", async () => {
    const L = await load();
    const cb = vi.fn();
    const off = L.onLedger(cb);
    L.onLedger(() => {
      throw new Error("x");
    });
    L.record({ ...base, label: "x", payload: {} });
    expect(cb).toHaveBeenCalledTimes(1);
    L.clearLedger();
    expect(cb).toHaveBeenCalledTimes(2);
    expect(L.readLedger()).toEqual([]);
    expect(ss.map.has(L.LEDGER_KEY)).toBe(false);
    off();
    L.record({ ...base, label: "y", payload: {} });
    expect(cb).toHaveBeenCalledTimes(2);
  });
});

describe("ledgerSummary / fieldCount", () => {
  it("trimiterile se numără doar spre rețea; pozele se adună; destinații unice", async () => {
    const L = await load();
    L.record({ dest: "local", kind: "ai_text", label: "cache", payload: {} });
    L.record({ dest: "claude", kind: "ai_images", label: "p", payload: { images: ["a", "b"] } });
    L.record({ dest: "supabase", kind: "mosh", label: "m", payload: {}, coalesce: true });
    L.record({ dest: "supabase", kind: "mosh", label: "m", payload: {}, coalesce: true });
    L.record({ dest: "claude", kind: "ai_text", label: "t", payload: {} });
    expect(L.ledgerSummary(L.readLedger())).toEqual({ sends: 4, photos: 2, dests: ["claude", "supabase"] });
  });

  it("rândul AI are 10 câmpuri anonime", async () => {
    const L = await load();
    const { toAnalyzeStats } = await import("@/lib/ai/client");
    const { DEMO } = await import("@/lib/demo");
    const stats = toAnalyzeStats(DEMO.stats, "night_shift", { selfieShare: 0, groupShare: 0, facesAvailable: false });
    L.ledgerAI({ mode: "text", stats, deviceId: "k3j9x2ab" });
    const [row] = L.readLedger();
    expect(row).toMatchObject({ dest: "claude", kind: "ai_text", photos: 0 });
    expect(L.fieldCount(row)).toBe(10);
    expect(row.fields.deviceId).toBe(L.ID_MASK);
  });
});

describe("ajutoarele pentru cei 4 expeditori nu aruncă nici cu argumente stricate", () => {
  it("ledgerAI / ledgerEvent / ledgerCrew / ledgerBroadcast", async () => {
    const L = await load();
    const bad = [undefined, null, 1, "x", Symbol("s")] as unknown[];
    for (const b of bad) {
      expect(() => L.ledgerAI(b as never)).not.toThrow();
      expect(() => L.ledgerEvent(b as never, b as never)).not.toThrow();
      expect(() => L.ledgerCrew(b as never, b as never)).not.toThrow();
      expect(() => L.ledgerBroadcast(b as never, b as never, true)).not.toThrow();
    }
  });

  it("etichete românești", async () => {
    const L = await load();
    L.ledgerEvent("mosh_join", "abc");
    L.ledgerCrew("crew_get", { p_code: "ABC234" });
    L.ledgerCrew("crew_get", { p_code: "ABC234" });
    L.ledgerBroadcast("mosh", { score: 3 }, false);
    L.ledgerBroadcast("stage", { title: "x" }, true);
    const rows = L.readLedger();
    expect(rows.map((r) => [r.label, r.dest, r.count])).toEqual([
      ["Cifră anonimă: Intrare în pit", "supabase", 1],
      ["Citești membrii crew-ului", "supabase", 2],
      ["Scorul live spre ecranul mare", "local", 1],
      ["Melodia de pe scenă, spre telefoane", "supabase", 1],
    ]);
    expect(rows[0].fields.ref).toBe(L.ID_MASK);
  });
});

describe("ledgerFromCache (demo cu textul AI din memoria telefonului)", () => {
  it("rând «Nimic trimis», cu cele 10 câmpuri și nota cinstită; nu se numără la trimiteri", async () => {
    const L = await load();
    const { toAnalyzeStats } = await import("@/lib/ai/client");
    const { DEMO } = await import("@/lib/demo");
    L.ledgerFromCache(toAnalyzeStats(DEMO.stats, "night_shift", { selfieShare: 0, groupShare: 0, facesAvailable: false }));
    const [row] = L.readLedger();
    expect(row).toMatchObject({ dest: "local", kind: "ai_text", photos: 0, note: "Acum n-a plecat nimic. Prima dată au plecat exact câmpurile astea." });
    expect(L.fieldCount(row)).toBe(10);
    expect(L.ledgerSummary([row]).sends).toBe(0);
    expect(() => L.ledgerFromCache(undefined)).not.toThrow();
  });
});
