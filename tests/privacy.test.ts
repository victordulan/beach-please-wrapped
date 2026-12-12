// F11: harta datelor și „Șterge datele mele” (lib/privacy.ts). Ordinea contează: întâi crew_leave
// (cheia crew-ului e încă în localStorage), abia apoi ștergerea locală.
import { afterEach, describe, expect, it, vi } from "vitest";
import { bpwKeysToClear, DATA_MAP, deleteMyData, KEEP_LOCAL_KEYS } from "@/lib/privacy";
import { FESTIVAL_BRAND } from "@/lib/festival";

function kv(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const LOCAL = {
  "bpw.deviceId": "qa123456",
  "bpw.crewKey": "abcdefghijkmnpqrstuvwx23",
  "bpw.crews": "[]",
  "bpw.nickname": "Ana",
  "bpw.moshPeaks": "[]",
  "bpw.moshCrew": "ABC234",
  "bpw.crewPayload": "{}",
  "bpw.pendingCrew": "XYZ789",
  "bpw.qa": "1",
  "bpw.demoAI.87": "{}",
  "other.app": "x",
};

afterEach(() => vi.unstubAllGlobals());

describe("deleteMyData", () => {
  it("iese din fiecare crew o dată, cât timp cheia crew-ului încă există", async () => {
    const local = kv(LOCAL);
    const seen: string[] = [];
    const leave = vi.fn(async (code: string) => {
      expect(local.getItem("bpw.crewKey")).not.toBeNull();
      seen.push(code);
      return { status: "ok" };
    });
    const r = await deleteMyData({ codes: ["ABC234", "abc234 ", "XYZ789", "DEMO42", "bad", "ABC234"], leave, local, session: null });
    expect(seen.sort()).toEqual(["ABC234", "XYZ789"]);
    expect(r.crewsLeft).toBe(2);
    expect(r.crewsFailed).toBe(0);
  });

  it("localStorage: rămân doar bpw.qa, bpw.demoAI.* și cheile altor aplicații", async () => {
    const local = kv(LOCAL);
    const r = await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local, session: null });
    expect([...local.map.keys()].sort()).toEqual(["bpw.demoAI.87", "bpw.qa", "other.app"]);
    expect(r.keysCleared).toBe(8);
  });

  it("sessionStorage: pleacă toate bpw.*", async () => {
    const session = kv({ "bpw.ledger": "[]", "bpw.invited": "1", x: "1" });
    const r = await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local: null, session });
    expect([...session.map.keys()]).toEqual(["x"]);
    expect(r.keysCleared).toBe(2);
  });

  it("crew-uri care nu răspund: numărate, iar ștergerea locală se face oricum", async () => {
    const cases: [(c: string) => Promise<{ status: string }>, "left" | "failed"][] = [
      [async () => ({ status: "error" }), "failed"],
      [async () => Promise.reject(new Error("x")), "failed"],
      [() => new Promise(() => {}), "failed"],
      [async () => ({ status: "ok" }), "left"],
      [async () => ({ status: "not_found" }), "left"],
      [async () => ({ status: "not_ready" }), "left"],
    ];
    for (const [leave, want] of cases) {
      const local = kv(LOCAL);
      const t = Date.now();
      const r = await deleteMyData({ codes: ["ABC234"], leave, local, session: null, timeoutMs: 20 });
      expect(Date.now() - t).toBeLessThan(500);
      expect(want === "left" ? r.crewsLeft : r.crewsFailed).toBe(1);
      expect(local.getItem("bpw.deviceId")).toBeNull();
    }
  });

  it("leave care aruncă sincron nu oprește nimic", async () => {
    const local = kv(LOCAL);
    const r = await deleteMyData({
      codes: ["ABC234"],
      leave: () => {
        throw new Error("sync");
      },
      local,
      session: null,
    });
    expect(r.crewsFailed).toBe(1);
    expect(local.getItem("bpw.crewKey")).toBeNull();
  });

  it("fără stocare → zero, fără excepții", async () => {
    await expect(deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local: null, session: null })).resolves.toEqual({
      crewsLeft: 0,
      crewsFailed: 0,
      keysCleared: 0,
    });
  });

  it("stocare care aruncă → nu aruncă", async () => {
    const bad = {
      get length(): number {
        throw new Error("x");
      },
      key: () => null,
      getItem: () => null,
      removeItem: () => {
        throw new Error("x");
      },
    };
    await expect(deleteMyData({ codes: ["ABC234"], leave: async () => ({ status: "ok" }), local: bad, session: bad })).resolves.toMatchObject({
      crewsLeft: 1,
      keysCleared: 0,
    });
  });

  it("după ștergere, telefonul primește alt deviceId", async () => {
    const local = kv({ "bpw.deviceId": "qa123456" });
    vi.stubGlobal("localStorage", local);
    await deleteMyData({ codes: [], leave: async () => ({ status: "ok" }), local, session: null });
    const { deviceId } = await import("@/lib/events");
    expect(deviceId()).not.toBe("qa123456");
  });
});

describe("bpwKeysToClear", () => {
  it("local păstrează QA și textele demo; session șterge tot bpw.*", () => {
    expect(bpwKeysToClear(["bpw.qa", "bpw.demoAI.1", "bpw.x", "y"], "local")).toEqual(["bpw.x"]);
    expect(bpwKeysToClear(["bpw.qa", "bpw.demoAI.1", "bpw.x", "y"], "session")).toEqual(["bpw.qa", "bpw.demoAI.1", "bpw.x"]);
    expect(KEEP_LOCAL_KEYS).toContain("bpw.qa");
  });
});

describe("DATA_MAP", () => {
  it("12 rânduri complete, fără numele festivalului (Art. 9.1)", () => {
    expect(DATA_MAP).toHaveLength(12);
    for (const r of DATA_MAP) for (const v of Object.values(r)) expect(typeof v === "string" && v.trim().length > 0).toBe(true);
    expect(JSON.stringify(DATA_MAP)).not.toContain(FESTIVAL_BRAND.name);
  });

  it("THE DROP (F1): rândul drop-ului spune cinstit ce pleacă, cine vede porecla și că telefonul poate intra singur", () => {
    // căutat după conținut, nu după poziție: alte ramuri adaugă rânduri tot la final
    const r = DATA_MAP.find((x) => x.what.startsWith("Rezultatul tău din drop"));
    expect(r).toBeDefined();
    expect(r!.what).toContain("porecla");
    expect(r!.where).toContain("Supabase Realtime");
    expect(r!.where).toContain("proiector");
    expect(r!.where).toContain("toate telefoanele");
    expect(r!.basis).toContain("intri singur");
    expect(r!.erase).toContain("Renunț");
    expect(r!.erase).toContain("înainte de zero");
  });

  it("acoperă Claude, Supabase și cele 7 zile ale crew-ului", () => {
    const s = JSON.stringify(DATA_MAP);
    expect(s).toContain("Claude");
    expect(s).toContain("Supabase");
    expect(s).toContain("7 zile");
  });
});
