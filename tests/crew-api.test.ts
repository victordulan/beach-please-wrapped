import { describe, expect, it } from "vitest";
import { crewPayloadFromStats } from "@/lib/crew";
import { classifyRpcError, makeCrewApi, type RpcClient } from "@/lib/crewApi";
import { DEMO } from "@/lib/demo";

type Call = { fn: string; args?: Record<string, unknown> };

/** Client fals: răspunsuri pe nume de funcție, plus jurnalul apelurilor. */
function fake(answers: Record<string, { data?: unknown; error?: { code?: string; message?: string } | null } | "throw" | "hang">) {
  const calls: Call[] = [];
  const client: RpcClient = {
    rpc(fn, args) {
      calls.push({ fn, args });
      const a = answers[fn];
      if (a === "throw") throw new Error("boom");
      if (a === "hang") return new Promise(() => {});
      return Promise.resolve({ data: a?.data ?? null, error: a?.error ?? null });
    },
  };
  return { client, calls };
}

const api = (c: RpcClient | null) => makeCrewApi(c, () => "dev12345", 30);

describe("classifyRpcError", () => {
  it("funcția sau tabelul lipsesc (SQL-ul nu e rulat încă) → not_ready", () => {
    expect(classifyRpcError({ code: "PGRST202", message: "Could not find the function public.crew_get" })).toBe("not_ready");
    expect(classifyRpcError({ code: "42883" })).toBe("not_ready");
    expect(classifyRpcError({ code: "42P01" })).toBe("not_ready");
    expect(classifyRpcError({ code: "PGRST205" })).toBe("not_ready");
  });
  it("codurile noastre din crew.sql", () => {
    expect(classifyRpcError({ code: "CRW04" })).toBe("not_found");
    expect(classifyRpcError({ code: "CRW09" })).toBe("full");
    expect(classifyRpcError({ code: "CRW00" })).toBe("invalid");
  });
  it("orice altceva (rețea, necunoscut) → error", () => {
    expect(classifyRpcError({ message: "TypeError: Failed to fetch" })).toBe("error");
    expect(classifyRpcError(new Error("x"))).toBe("error");
    expect(classifyRpcError(null)).toBe("error");
  });
});

describe("makeCrewApi", () => {
  it("fără Supabase → not_ready la toate, fără să arunce", async () => {
    const a = api(null);
    expect(await a.createCrew("x")).toEqual({ status: "not_ready" });
    expect(await a.getCrew("ABC234")).toEqual({ status: "not_ready" });
    expect(await a.joinCrew("ABC234", "Ana", null)).toEqual({ status: "not_ready" });
    expect(await a.leaveCrew("ABC234")).toEqual({ status: "not_ready" });
  });

  it("createCrew întoarce codul nou; numele gol pleacă null", async () => {
    const { client, calls } = fake({ crew_create: { data: "ABC234" } });
    expect(await api(client).createCrew("  ")).toEqual({ status: "ok", data: "ABC234" });
    expect(calls[0]).toEqual({ fn: "crew_create", args: { p_name: null } });
  });

  it("createCrew cu un răspuns ciudat → error", async () => {
    const { client } = fake({ crew_create: { data: 42 } });
    expect(await api(client).createCrew()).toEqual({ status: "error" });
  });

  it("RPC-ul lipsește (PGRST202) → not_ready", async () => {
    const { client } = fake({ crew_create: { error: { code: "PGRST202" } } });
    expect(await api(client).createCrew()).toEqual({ status: "not_ready" });
  });

  it("rpc aruncă sau nu răspunde → error, nu excepție", async () => {
    expect(await api(fake({ crew_get: "throw", crew_info: "throw" }).client).getCrew("ABC234")).toEqual({ status: "error" });
    expect(await api(fake({ crew_leave: "hang" }).client).leaveCrew("ABC234")).toEqual({ status: "error" });
  });

  it("getCrew: porecle curățate, payload validat, is_me, fără id-uri de telefon", async () => {
    const p = crewPayloadFromStats(DEMO.stats, "night_shift");
    const { client, calls } = fake({
      crew_info: { data: [{ name: "Gașca", created_at: "2026-07-13T10:00:00Z", expires_at: "2026-07-20T10:00:00Z", members: 2 }] },
      crew_get: {
        data: [
          { nickname: "Ana", payload: p, updated_at: "2026-07-13T10:00:00Z", is_me: true },
          { nickname: "fuckboy", payload: {}, updated_at: null, is_me: false },
        ],
      },
    });
    const r = await api(client).getCrew(" abc-234 ");
    expect(r).toEqual({
      status: "ok",
      data: {
        code: "ABC234",
        name: "Gașca",
        expiresAt: "2026-07-20T10:00:00Z",
        memberCount: 2,
        members: [
          { nickname: "Ana", payload: p, updatedAt: "2026-07-13T10:00:00Z", isMe: true },
          { nickname: "Anonim", payload: null, updatedAt: null, isMe: false },
        ],
      },
    });
    expect(calls.find((c) => c.fn === "crew_get")?.args).toEqual({ p_code: "ABC234", p_device: "dev12345" });
  });

  it("getCrew: crew inexistent sau cod invalid → not_found", async () => {
    // străin (crew_get îi refuză lista): vede doar câți sunt, din crew_info
    const stranger = fake({ crew_info: { data: [{ name: null, expires_at: "2026-07-20T10:00:00Z", members: 4 }] }, crew_get: { data: [] } });
    const s = await api(stranger.client).getCrew("ABC234");
    expect(s.status === "ok" && s.data).toMatchObject({ members: [], memberCount: 4 });
    const { client, calls } = fake({ crew_info: { data: [] }, crew_get: { data: [] } });
    expect(await api(client).getCrew("ABC234")).toEqual({ status: "not_found" });
    expect(await api(client).getCrew("OOOO")).toEqual({ status: "not_found" });
    expect(calls.filter((c) => c.args?.p_code === "OOOO")).toHaveLength(0);
  });

  it("joinCrew trimite porecla curățată și payload-ul; fără Wrapped → {}", async () => {
    const p = crewPayloadFromStats(DEMO.stats, null);
    const { client, calls } = fake({ crew_join: { data: null } });
    expect(await api(client).joinCrew("ABC234", "  Ana  ", p)).toEqual({ status: "ok", data: null });
    expect(calls[0]).toEqual({ fn: "crew_join", args: { p_code: "ABC234", p_device: "dev12345", p_nick: "Ana", p_payload: p } });
    await api(client).joinCrew("ABC234", "", null);
    expect(calls[1].args).toMatchObject({ p_nick: "Anonim", p_payload: {} });
  });

  it("joinCrew: plin → full; crew-ul demo nu atinge rețeaua", async () => {
    const { client, calls } = fake({ crew_join: { error: { code: "CRW09" } } });
    expect(await api(client).joinCrew("ABC234", "Ana", null)).toEqual({ status: "full" });
    expect(await api(client).joinCrew("DEMO42", "Ana", null)).toEqual({ status: "invalid" });
    expect(calls).toHaveLength(1);
  });
});
