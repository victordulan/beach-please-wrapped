// F11: deleteMyDataNow cu crewApi-ul real și un Supabase fals: crew_leave pleacă cu cheia încă salvată,
// apoi bpw.* dispare (fără bpw.qa / bpw.demoAI.*), iar lista «Ce a plecat» păstrează doar chitanța.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function kv(init: Record<string, string> = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

const KEY = "abcdefghijkmnpqrstuvwx23";
let local: ReturnType<typeof kv>;
let session: ReturnType<typeof kv>;
const calls: { fn: string; args: Record<string, unknown>; keyAtCall: string | null }[] = [];
let answer: () => Promise<{ data: unknown; error: unknown }> = async () => ({ data: null, error: null });

beforeEach(() => {
  vi.resetModules();
  calls.length = 0;
  answer = async () => ({ data: null, error: null });
  local = kv({
    "bpw.crews": JSON.stringify([{ code: "ABC234", name: "Masa 4" }]),
    "bpw.pendingCrew": "XYZ789",
    "bpw.crewKey": KEY,
    "bpw.deviceId": "qa123456",
    "bpw.nickname": "Ana",
    "bpw.qa": "1",
    "bpw.demoAI.87": "{}",
  });
  session = kv({ "bpw.ledger": "[]", "bpw.invited": "1" });
  vi.stubGlobal("window", { addEventListener() {}, removeEventListener() {} });
  vi.stubGlobal("localStorage", local);
  vi.stubGlobal("sessionStorage", session);
  vi.doMock("@/lib/supabase", () => ({
    supabase: {
      rpc: (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args, keyAtCall: local.getItem("bpw.crewKey") });
        return answer();
      },
    },
  }));
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.doUnmock("@/lib/supabase");
});

describe("deleteMyDataNow", () => {
  it("crewsToLeave = lista locală + crew-ul în așteptare", async () => {
    const { crewsToLeave } = await import("@/lib/privacyDelete");
    expect(crewsToLeave().sort()).toEqual(["ABC234", "XYZ789"]);
  });

  it("iese din crew-uri cu cheia încă pe telefon, apoi șterge; rămâne doar chitanța în listă", async () => {
    const { deleteMyDataNow } = await import("@/lib/privacyDelete");
    const r = await deleteMyDataNow();
    expect(calls.map((c) => [c.fn, c.args.p_code, c.args.p_device, c.keyAtCall])).toEqual([
      ["crew_leave", "ABC234", KEY, KEY],
      ["crew_leave", "XYZ789", KEY, KEY],
    ]);
    expect(r).toEqual({ crewsLeft: 2, crewsFailed: 0, keysCleared: 7 });
    expect([...local.map.keys()].sort()).toEqual(["bpw.demoAI.87", "bpw.qa"]);
    const { readLedger } = await import("@/lib/ledger");
    const rows = readLedger();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ dest: "local", kind: "delete", fields: { crewuriParasite: 2, crewuriFaraRaspuns: 0, dateSterse: 7 } });
    expect(session.map.has("bpw.invited")).toBe(false);
  });

  it("rețea căzută: crew-urile se numără ca fără răspuns, ștergerea locală se face oricum", async () => {
    answer = () => new Promise(() => {});
    const { deleteMyDataNow } = await import("@/lib/privacyDelete");
    const r = await deleteMyDataNow(20);
    expect(r.crewsFailed).toBe(2);
    expect(local.getItem("bpw.crewKey")).toBeNull();
  });
});
