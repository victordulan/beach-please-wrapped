import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CREWS_KEY, crewPayloadFromStats } from "@/lib/crew";
import { CREW_KEY, CREW_PAYLOAD_KEY, crewAfterWrapped, crewKey, PENDING_CREW_KEY, realPayload } from "@/lib/crewApi";
import { DEMO } from "@/lib/demo";

/** localStorage în memorie, ca pe telefon. */
function memoryStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    dump: () => Object.fromEntries(m),
  };
}

const REAL_STATS = { ...DEMO.stats, topMosh: null, latestShot: null }; // „pozele mele”, diferit de demo
const tick = () => new Promise((r) => setTimeout(r, 0));

let ls: ReturnType<typeof memoryStorage>;
const ok = vi.fn(async () => ({ status: "ok" as const, data: null }));

function setup(init: Record<string, string> = {}, search = "") {
  ls = memoryStorage(init);
  vi.stubGlobal("localStorage", ls);
  vi.stubGlobal("location", { search });
}

beforeEach(() => ok.mockClear());
afterEach(() => vi.unstubAllGlobals());

describe("crewKey (cheia crew-ului, nu id-ul de dispozitiv)", () => {
  it("≥16 caractere din crypto.getRandomValues, salvată în bpw.crewKey și refolosită", () => {
    setup({ "bpw.deviceId": "abc12345" });
    const spy = vi.spyOn(globalThis.crypto, "getRandomValues");
    const k = crewKey();
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    expect(k).toMatch(/^[a-z0-9]{16,64}$/);
    expect(k.length).toBeGreaterThanOrEqual(16);
    expect(ls.getItem(CREW_KEY)).toBe(k);
    expect(crewKey()).toBe(k);
    expect(k).not.toBe("abc12345");
  });

  it("două telefoane → chei diferite", () => {
    setup();
    const a = crewKey();
    setup();
    expect(crewKey()).not.toBe(a);
  });

  it("o cheie salvată stricată (scurtă sau cu caractere ciudate) se înlocuiește", () => {
    for (const bad of ["abc", "x".repeat(10), "a b c d e f g h i j k l", "<script>alert(1)</script>"]) {
      setup({ [CREW_KEY]: bad });
      const k = crewKey();
      expect(k).not.toBe(bad);
      expect(k).toMatch(/^[a-z0-9]{16,64}$/);
    }
  });

  it("fără localStorage → tot o cheie validă, aceeași pe durata sesiunii", () => {
    vi.stubGlobal("localStorage", undefined);
    const k = crewKey();
    expect(k).toMatch(/^[a-z0-9]{16,64}$/);
    expect(crewKey()).toBe(k);
  });
});

describe("crewAfterWrapped: demo-ul nu ajunge niciodată într-un crew real", () => {
  it("Wrapped real: salvează fără flag și intră în crew-urile acceptate (lista + în așteptare)", async () => {
    setup({ [CREWS_KEY]: JSON.stringify([{ code: "ABC234", name: "A" }]), [PENDING_CREW_KEY]: "XYZ789" }, "?crew=XYZ789");
    crewAfterWrapped(REAL_STATS, "night_shift", {}, ok);
    await tick();
    const saved = JSON.parse(ls.getItem(CREW_PAYLOAD_KEY)!);
    expect(saved.demo).toBeUndefined();
    expect(ok.mock.calls.map((c) => (c as unknown[])[0]).sort()).toEqual(["ABC234", "XYZ789"]);
    expect((ok.mock.calls[0] as unknown[])[2]).toEqual(crewPayloadFromStats(REAL_STATS, "night_shift"));
    expect(ls.getItem(PENDING_CREW_KEY)).toBeNull(); // intrarea a reușit → nu mai e în așteptare
  });

  it("demo: salvează cu {demo: true} și NU intră nicăieri, nici cu ?crew și crew în așteptare", async () => {
    setup({ [CREWS_KEY]: JSON.stringify([{ code: "ABC234", name: "A" }]), [PENDING_CREW_KEY]: "ABC234" }, "?crew=ABC234");
    crewAfterWrapped(DEMO.stats, "mosh_pit_menace", { demo: true }, ok);
    await tick();
    expect(JSON.parse(ls.getItem(CREW_PAYLOAD_KEY)!).demo).toBe(true);
    expect(ok).not.toHaveBeenCalled();
    expect(ls.getItem(PENDING_CREW_KEY)).toBe("ABC234"); // așteaptă Wrapped-ul real
  });

  it("demo nu suprascrie NICIODATĂ un payload real", () => {
    setup();
    crewAfterWrapped(REAL_STATS, "night_shift", {}, ok);
    const real = ls.getItem(CREW_PAYLOAD_KEY);
    crewAfterWrapped(DEMO.stats, "mosh_pit_menace", { demo: true }, ok);
    expect(ls.getItem(CREW_PAYLOAD_KEY)).toBe(real);
  });

  it("un Wrapped real făcut mai târziu suprascrie payload-ul demo", () => {
    setup();
    crewAfterWrapped(DEMO.stats, "mosh_pit_menace", { demo: true }, ok);
    crewAfterWrapped(REAL_STATS, "night_shift", {}, ok);
    const saved = JSON.parse(ls.getItem(CREW_PAYLOAD_KEY)!);
    expect(saved.demo).toBeUndefined();
    expect(saved.persona).toBe("night_shift");
  });

  it("?crew=CODE fără acord (nu e în listă, nici în așteptare) → nu intră", async () => {
    setup({}, "?crew=ABC234");
    crewAfterWrapped(REAL_STATS, "night_shift", {}, ok);
    await tick();
    expect(ok).not.toHaveBeenCalled();
  });

  it("nu aruncă niciodată (stocare care aruncă)", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceeded");
      },
      removeItem: () => undefined,
    });
    vi.stubGlobal("location", { search: "" });
    expect(() => crewAfterWrapped(REAL_STATS, null, {}, ok)).not.toThrow();
  });
});

describe("realPayload (ce poate pleca spre un crew real)", () => {
  it("payload real → îl dă; demo sau nimic → null", () => {
    setup();
    expect(realPayload()).toBeNull();
    crewAfterWrapped(DEMO.stats, "mosh_pit_menace", { demo: true }, ok);
    expect(realPayload()).toBeNull();
    crewAfterWrapped(REAL_STATS, "night_shift", {}, ok);
    expect(realPayload()).toEqual(crewPayloadFromStats(REAL_STATS, "night_shift"));
  });
});
