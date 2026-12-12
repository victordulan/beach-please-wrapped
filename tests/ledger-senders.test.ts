// F11: cei 4 expeditori (AI, events, crew, realtime) scriu în lista locală o singură linie, mascată,
// iar comportamentul lor rămâne exact cel de dinainte, chiar dacă sessionStorage aruncă.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function fakeStorage(opts: { throwAll?: boolean } = {}) {
  const map = new Map<string, string>();
  const t = () => {
    if (opts.throwAll) throw new DOMException("denied", "SecurityError");
  };
  return {
    map,
    get length() {
      t();
      return map.size;
    },
    key: (i: number) => (t(), [...map.keys()][i] ?? null),
    getItem: (k: string) => (t(), map.get(k) ?? null),
    setItem: (k: string, v: string) => (t(), void map.set(k, String(v))),
    removeItem: (k: string) => (t(), void map.delete(k)),
    clear: () => map.clear(),
  };
}

const KEY = "abcdefghijkmnpqrstuvwx23";
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const OK_AI = {
  persona: "night_shift",
  personaLine: "x",
  captions: { intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro: "f" },
};

let session: ReturnType<typeof fakeStorage>;
beforeEach(() => {
  vi.resetModules();
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  session = fakeStorage();
  vi.stubGlobal("sessionStorage", session);
  vi.stubGlobal("localStorage", fakeStorage());
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/supabase");
  vi.useRealTimers();
});

const ledger = () => import("@/lib/ledger");
const NO_FACES = { selfieShare: 0, groupShare: 0, facesAvailable: false };

describe("AI (lib/ai/client.ts)", () => {
  it("text: un rând Claude cu 9 câmpuri, id mascat, 0 poze; cererea către server nu conține nicio poreclă", async () => {
    vi.stubGlobal("localStorage", Object.assign(fakeStorage(), {}));
    localStorage.setItem("bpw.nickname", "Ana Pop");
    const f = vi.fn(async (_u: string, _i: RequestInit) => json(500, { error: "x" }));
    vi.stubGlobal("fetch", f);
    const { fetchWrappedAI, toAnalyzeStats } = await import("@/lib/ai/client");
    const { DEMO } = await import("@/lib/demo");
    expect(await fetchWrappedAI(toAnalyzeStats(DEMO.stats, "night_shift", NO_FACES))).toBeNull();
    const body = JSON.parse(String(f.mock.calls[0][1].body));
    expect(Object.keys(body).sort()).toEqual(["deviceId", "mode", "stats"]);
    expect(String(f.mock.calls[0][1].body)).not.toContain("Ana Pop");
    const L = await ledger();
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dest: "claude", kind: "ai_text", photos: 0 });
    expect(Object.keys(rows[0].fields.stats as object)).toHaveLength(9);
    expect(rows[0].fields.deviceId).toBe(L.ID_MASK);
  });

  it("poze refuzate → două rânduri; conținutul pozelor nu apare nicăieri", async () => {
    const f = vi.fn(async (_u: string, init: RequestInit) => (JSON.parse(String(init.body)).mode === "images" ? json(403, { error: "no" }) : json(200, OK_AI)));
    vi.stubGlobal("fetch", f);
    const { fetchWrappedAI, toAnalyzeStats } = await import("@/lib/ai/client");
    const { DEMO } = await import("@/lib/demo");
    expect(await fetchWrappedAI(toAnalyzeStats(DEMO.stats, "night_shift", NO_FACES), ["QUFBQQ==", "QkJCQg=="])).toEqual(OK_AI);
    const rows = (await ledger()).readLedger();
    expect(rows.map((r) => [r.kind, r.photos])).toEqual([
      ["ai_images", 2],
      ["ai_text", 0],
    ]);
    expect(JSON.stringify(rows) + session.map.get("bpw.ledger")).not.toContain("QUFBQQ");
  });

  it("sessionStorage care aruncă: același rezultat, aceleași cereri", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage({ throwAll: true }));
    const f = vi.fn(async () => json(200, OK_AI));
    vi.stubGlobal("fetch", f);
    const { fetchWrappedAI, toAnalyzeStats } = await import("@/lib/ai/client");
    const { DEMO } = await import("@/lib/demo");
    expect(await fetchWrappedAI(toAnalyzeStats(DEMO.stats, "night_shift", NO_FACES))).toEqual(OK_AI);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

type Call = { fn: string; args?: Record<string, unknown> };
function fakeRpc(answers: Record<string, unknown> = {}) {
  const calls: Call[] = [];
  return {
    calls,
    client: {
      rpc(fn: string, args?: Record<string, unknown>) {
        calls.push({ fn, args });
        return Promise.resolve({ data: answers[fn] ?? null, error: null });
      },
    },
  };
}

describe("crew (lib/crewApi.ts)", () => {
  it("crew_join: cod, cheie și poreclă mascate; seturile rămân", async () => {
    const { makeCrewApi } = await import("@/lib/crewApi");
    const { crewPayloadFromStats } = await import("@/lib/crew");
    const { DEMO } = await import("@/lib/demo");
    const { client, calls } = fakeRpc();
    const api = makeCrewApi(client, () => KEY, 30);
    expect(await api.joinCrew("ABC234", "Ana Pop", crewPayloadFromStats(DEMO.stats, null))).toEqual({ status: "ok", data: null });
    expect(calls[0].args?.p_code).toBe("ABC234"); // serverul primește tot ce primea
    const L = await ledger();
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dest: "supabase", kind: "crew", label: "Intri în crew / îți actualizezi datele" });
    expect(rows[0].fields.p_code).toBe(L.CODE_MASK);
    expect(rows[0].fields.p_device).toBe(L.ID_MASK);
    expect(rows[0].fields.p_nick).toBe(L.NICK_MASK);
    expect(Array.isArray((rows[0].fields.p_payload as { sets: unknown }).sets)).toBe(true);
    const s = JSON.stringify(rows) + session.map.get("bpw.ledger");
    for (const bad of ["ABC234", KEY, "Ana Pop"]) expect(s).not.toContain(bad);
  });

  it("citirile repetate se strâng într-un rând; fără client nu se scrie nimic", async () => {
    const { makeCrewApi } = await import("@/lib/crewApi");
    const { client } = fakeRpc({ crew_info: [{ name: "x", expires_at: null, members: 1 }], crew_get: [] });
    const api = makeCrewApi(client, () => KEY, 30);
    await api.getCrew("ABC234");
    await api.getCrew("ABC234");
    const rows = (await ledger()).readLedger();
    const get = rows.filter((r) => r.label === "Citești membrii crew-ului");
    expect(get).toHaveLength(1);
    expect(get[0].count).toBe(2);
    (await ledger()).clearLedger();
    expect(await makeCrewApi(null, () => KEY, 30).leaveCrew("ABC234")).toEqual({ status: "not_ready" });
    expect((await ledger()).readLedger()).toHaveLength(0);
  });

  it("sessionStorage care aruncă: același rezultat", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage({ throwAll: true }));
    const { makeCrewApi } = await import("@/lib/crewApi");
    const { client, calls } = fakeRpc({ crew_create: "ABC234" });
    expect(await makeCrewApi(client, () => KEY, 30).createCrew("x")).toEqual({ status: "ok", data: "ABC234" });
    expect(calls).toHaveLength(1);
  });
});

function fakeSupabase() {
  const httpSend = vi.fn(async (_e: string, _p: unknown, _o?: unknown) => ({ success: true }));
  const ch = { httpSend, on: () => ch, subscribe: () => ch };
  return { httpSend, client: { channel: vi.fn(() => ch), removeChannel: vi.fn(async () => "ok") } };
}

describe("realtime (lib/realtime.ts)", () => {
  it("scorurile de mosh: un rând ×N, codul crew-ului doar ca sha256, porecla mascată", async () => {
    const sb = fakeSupabase();
    vi.doMock("@/lib/supabase", () => ({ supabase: sb.client }));
    const rt = await import("@/lib/realtime");
    for (let i = 0; i < 3; i++)
      expect(await rt.publishScore({ deviceId: "k3j9x2ab", nickname: "Ana Pop", score: 40 + i, peakG: 2, at: i, crew: { code: "ABC234", name: "Masa 4" } })).toBe(true);
    expect(sb.httpSend).toHaveBeenCalledTimes(3);
    const L = await ledger();
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ kind: "mosh", dest: "supabase", count: 3 });
    expect((rows[0].fields.crew as { code: string }).code).toMatch(/^sha256:[0-9A-F]{8}$/);
    expect(rows[0].fields.deviceId).toBe(L.ID_MASK);
    expect(rows[0].fields.nickname).toBe(L.NICK_MASK);
    const s = JSON.stringify(rows) + session.map.get("bpw.ledger");
    for (const bad of ["ABC234", "k3j9x2ab", "Ana Pop", "Masa 4"]) expect(s).not.toContain(bad);
  });

  it("fără Supabase (BroadcastChannel) → «Nimic trimis»", async () => {
    vi.doMock("@/lib/supabase", () => ({ supabase: null }));
    const posted: unknown[] = [];
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        postMessage(m: unknown) {
          posted.push(m);
        }
        addEventListener() {}
        removeEventListener() {}
      },
    );
    const rt = await import("@/lib/realtime");
    expect(await rt.publishScore({ deviceId: "d", nickname: "A", score: 1, peakG: 0, at: 1 })).toBe(true);
    expect(posted).toHaveLength(1);
    expect((await ledger()).readLedger()[0].dest).toBe("local");
  });

  it("sessionStorage care aruncă: trimiterea pleacă la fel", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage({ throwAll: true }));
    const sb = fakeSupabase();
    vi.doMock("@/lib/supabase", () => ({ supabase: sb.client }));
    const rt = await import("@/lib/realtime");
    expect(await rt.publishScore({ deviceId: "d", nickname: "A", score: 1, peakG: 0, at: 1 })).toBe(true);
    expect(sb.httpSend).toHaveBeenCalledTimes(1);
  });
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe("events (lib/events.ts)", () => {
  it("track: un rând cu ref mascat; în modul QA nu pleacă nimic, deci nu apare nimic", async () => {
    // hardening.sql nerulat încă: rpc('track_event') lipsește (PGRST202) → insert direct, ca înainte
    const insert = vi.fn(() => Promise.resolve({ error: null }));
    const rpc = vi.fn(() => Promise.resolve({ error: { code: "PGRST202" }, status: 404 }));
    vi.doMock("@/lib/supabase", () => ({ supabase: { rpc, from: () => ({ insert }) } }));
    vi.stubGlobal("location", { search: "" });
    const ev = await import("@/lib/events");
    ev.track("mosh_join", "abc12345");
    await flush();
    expect(rpc).toHaveBeenCalledWith("track_event", { p_type: "mosh_join", p_ref: "abc12345" });
    expect(insert).toHaveBeenCalledWith({ type: "mosh_join", ref: "abc12345" });
    const L = await ledger();
    const rows = L.readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("Cifră anonimă: Intrare în pit");
    expect(rows[0].fields.ref).toBe(L.ID_MASK);

    L.clearLedger();
    vi.stubGlobal("location", { search: "?qa" });
    ev.track("mosh_join", "abc12345");
    await flush();
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(insert).toHaveBeenCalledTimes(1);
    expect(L.readLedger()).toHaveLength(0);
  });

  it("sessionStorage care aruncă: insert pleacă la fel", async () => {
    vi.stubGlobal("sessionStorage", fakeStorage({ throwAll: true }));
    const insert = vi.fn(() => Promise.resolve({ error: null }));
    const rpc = vi.fn(() => Promise.resolve({ error: null, status: 204 }));
    vi.doMock("@/lib/supabase", () => ({ supabase: { rpc, from: () => ({ insert }) } }));
    vi.stubGlobal("location", { search: "" });
    const ev = await import("@/lib/events");
    expect(() => ev.track("story_shared", "abc")).not.toThrow();
    await flush();
    expect(rpc).toHaveBeenCalledWith("track_event", { p_type: "story_shared", p_ref: "abc" });
    expect(insert).not.toHaveBeenCalled(); // funcția există: nimic pe lângă ea
  });
});
