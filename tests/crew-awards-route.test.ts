// POST /api/crew-awards: gărzi, erori, cererea către Claude. Claude e simulat: niciun apel plătit. Date fictive.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { create, ctorOpts, APIError, APIConnectionTimeoutError } = vi.hoisted(() => {
  class APIError extends Error {}
  class APIConnectionTimeoutError extends APIError {}
  return { create: vi.fn(), ctorOpts: [] as unknown[], APIError, APIConnectionTimeoutError };
});

vi.mock("@anthropic-ai/sdk", () => {
  class Anthropic {
    static APIError = APIError;
    static APIConnectionTimeoutError = APIConnectionTimeoutError;
    beta = { messages: { create } };
    constructor(opts: unknown) {
      ctorOpts.push(opts);
    }
  }
  return { default: Anthropic };
});
vi.mock("@anthropic-ai/sdk/helpers/beta/zod", () => ({
  betaZodOutputFormat: () => ({ type: "json_schema", schema: { type: "object" }, parse: () => null }),
}));

import { POST } from "@/app/api/crew-awards/route";
import { fetchCrewAwards } from "@/lib/ai/crewAwardsClient";
import { CrewAwardsRequest } from "@/lib/ai/crewAwardsSchema";
import { type AwardStats, toAwardStats, withDemoNominee } from "@/lib/crewAwards";
import { demoCrewData } from "@/lib/crewDemo";
import demoCrew from "@/data/crew-demo.json";

const STATS = {
  crewSize: 2,
  distinctSets: 5,
  crewSet: { count: 2, of: 2 },
  members: [
    { id: "M1", sets: 4, minutes: 200, days: 3, latestShot: "05:12", topMosh: 88, persona: "night_shift", lateSets: 2, crewSet: 45, companion: { id: "M2", minutes: 150, sets: 3 } },
    { id: "M2", sets: 3, minutes: 150, days: 2, latestShot: "01:30", topMosh: null, persona: null, lateSets: 1, crewSet: 40, companion: { id: "M1", minutes: 150, sets: 3 } },
  ],
};
const body = (stats: unknown = STATS, deviceId?: string) => ({ stats, ...(deviceId ? { deviceId } : {}) });
const GOOD = { title: "Închide festivalul", member: "M1", statKey: "latestShot", reason: "Ultima poză din toată gașca." };

let ipSeq = 0;
const freshIp = () => `203.0.113.${++ipSeq}`;
function post(b: unknown, ip = freshIp(), headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/crew-awards", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...headers },
      body: typeof b === "string" ? b : JSON.stringify(b),
    }),
  );
}
const reply = (out: unknown = { awards: [GOOD] }, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }],
});

async function expectJsonError(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  const j = await res.json();
  expect(j.error).toBe(error);
  expect(Object.keys(j).sort()).toEqual(["error", "message"]);
}

let clock = Date.UTC(2026, 11, 12, 20, 0, 0);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((clock += 10 * 60_000));
  create.mockReset();
  create.mockResolvedValue(reply());
  ctorOpts.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const userText = () => create.mock.calls.at(-1)![0].messages[0].content[0].text as string;

describe("POST /api/crew-awards", () => {
  it("cererea bună → 200 {awards, dropped}; claude-opus-5-5, effort low, fallback, fără sampling/thinking", async () => {
    const res = await post(body(STATS, "qa-awards-1"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(Object.keys(j).sort()).toEqual(["awards", "dropped"]);
    expect(j.awards[0]).toMatchObject({ ...GOOD, source: "ai" });
    expect(create).toHaveBeenCalledTimes(1);
    const p = create.mock.calls[0][0];
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.output_config.effort).toBe("low");
    expect(p.output_config.format.type).toBe("json_schema");
    expect("parse" in p.output_config.format).toBe(false);
    expect(p.fallbacks).toBe("default");
    expect(p.betas).toContain("server-side-fallback-2026-07-01");
    for (const k of ["temperature", "top_p", "top_k", "thinking"]) expect(p).not.toHaveProperty(k);
    const opts = ctorOpts[0] as { timeout: number; maxRetries: number };
    expect(opts.maxRetries).toBe(0);
    expect(opts.timeout).toBeLessThan(30_000);
  });

  it("premiile greșite se aruncă unul câte unul", async () => {
    create.mockResolvedValue(reply({ awards: [GOOD, { ...GOOD, member: "M9" }, { ...GOOD, statKey: "topMosh", reason: "Mosh la 04:00" }] }));
    const j = await (await post(body())).json();
    expect(j.awards).toHaveLength(1);
    expect(j.dropped).toBe(2);
    expect(j.awards[0].source).toBe("ai");
  });

  it("la Claude pleacă doar M-id-uri și cifre", async () => {
    await post(body());
    const t = userText();
    expect(t).toContain("M1");
    for (const s of ["nickname", "isMe", "deviceId", "qa-"]) expect(t).not.toContain(s);
  });

  it("o poreclă scăpată sau un câmp în plus → 400, fără apel la Claude", async () => {
    const withNick = { ...STATS, members: [{ ...STATS.members[0], nickname: "Ana" }, STATS.members[1]] };
    await expectJsonError(await post(body(withNick)), 400, "bad_request");
    await expectJsonError(await post({ ...body(), crewName: "Gașca" }), 400, "bad_request");
    expect(create).not.toHaveBeenCalled();
  });

  it("schema strictă: id-uri, companion, mărime, ore", async () => {
    const m = STATS.members;
    const bad = [
      { ...STATS, members: [m[0], { ...m[1], id: "M3", companion: null }] },
      { ...STATS, members: [{ ...m[0], companion: { id: "M7", minutes: 10, sets: 1 } }, m[1]] },
      { ...STATS, members: [{ ...m[0], companion: { id: "M1", minutes: 10, sets: 1 } }, m[1]] },
      { ...STATS, crewSize: 1, members: [{ ...m[0], companion: null }] },
      { ...STATS, members: [{ ...m[0], latestShot: "25:00" }, m[1]] },
      { ...STATS, crewSize: 3 },
      { ...STATS, members: [{ ...m[0], persona: "Ion Popescu" }, m[1]] },
    ];
    for (const s of bad) await expectJsonError(await post(body(s)), 400, "bad_request");
    expect(create).not.toHaveBeenCalled();
  });

  it("body mare → 413; JSON stricat → 400; body gol → 400", async () => {
    await expectJsonError(await post(body(), freshIp(), { "content-length": String(30 * 1024) }), 413, "too_large");
    await expectJsonError(await post(JSON.stringify({ ...body(), pad: "x".repeat(30 * 1024) })), 413, "too_large");
    await expectJsonError(await post("{nu e json"), 400, "bad_request");
    await expectJsonError(await post({}), 400, "bad_request");
  });

  it("erori: refuz 422, fără ieșire 502, timeout 504, API 502, max_tokens 502; mereu {error, message}", async () => {
    create.mockResolvedValue(reply("Nu pot.", "refusal"));
    await expectJsonError(await post(body()), 422, "refusal");
    create.mockResolvedValue(reply({ awards: [GOOD] }, "max_tokens"));
    await expectJsonError(await post(body()), 502, "upstream");
    create.mockResolvedValue({ stop_reason: "end_turn", content: [] });
    await expectJsonError(await post(body()), 502, "upstream");
    create.mockResolvedValue(reply("nu e json"));
    await expectJsonError(await post(body()), 502, "upstream");
    create.mockResolvedValue(reply({ nimic: 1 }));
    await expectJsonError(await post(body()), 502, "upstream");
    create.mockRejectedValue(new APIConnectionTimeoutError("t"));
    await expectJsonError(await post(body()), 504, "timeout");
    create.mockRejectedValue(new APIError("boom /secret/path.ts"));
    await expectJsonError(await post(body()), 502, "upstream");
  });

  it("același telefon de 7 ori → al 7-lea 429 cu retry-after; Claude chemat de 6 ori", async () => {
    const ip = freshIp();
    for (let i = 0; i < 6; i++) expect((await post(body(STATS, "same-phone"), ip)).status).toBe(200);
    const res = await post(body(STATS, "same-phone"), ip);
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(create).toHaveBeenCalledTimes(6);
  });

  it("awards [] de la model → 200 {awards: [], dropped: 0}", async () => {
    create.mockResolvedValue(reply({ awards: [] }));
    const res = await post(body());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ awards: [], dropped: 0 });
  });
});

// Costul (coordonator, punctul 2): un script care rotește IP-ul și deviceId-ul nu trece de bugetul instanței.
describe("POST /api/crew-awards: limitele de cost", () => {
  it("bugetul pe minut: a 16-a cerere, de pe IP-uri și telefoane diferite → 429 JSON, fără apel la Claude; telefonul cade pe premiile locale", async () => {
    for (let i = 0; i < 15; i++) expect((await post(body(STATS, `rot-${i}`))).status).toBe(200);
    const res = await post(body(STATS, "rot-15"));
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(create).toHaveBeenCalledTimes(15);
    // clientul real, legat direct de rută: 429 → null → CrewAwards rămâne pe premiile calculate pe telefon
    vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
      POST(new Request(`http://localhost${url}`, { ...init, headers: { ...(init.headers as Record<string, string>), "x-forwarded-for": freshIp() } })),
    );
    expect(await fetchCrewAwards(STATS as unknown as AwardStats)).toBeNull();
    expect(create).toHaveBeenCalledTimes(15);
  });

  it("plasa pe IP (20/min) numără orice cerere, înaintea body-ului: a 21-a de pe același IP → 429", async () => {
    const ip = freshIp();
    for (let i = 0; i < 20; i++) await expectJsonError(await post("{stricat", ip), 400, "bad_request");
    await expectJsonError(await post(body(STATS, "valid"), ip), 429, "rate_limited");
    expect(create).not.toHaveBeenCalled();
  });

  it("toate sau nimic: un 429 de la bugetul global nu consumă limita telefonului", async () => {
    for (let i = 0; i < 15; i++) expect((await post(body(STATS, `g-${i}`))).status).toBe(200); // bugetul pe minut, plin
    vi.setSystemTime((clock += 30_000));
    const ip = freshIp();
    for (let i = 0; i < 6; i++) await expectJsonError(await post(body(STATS, "phone-b"), ip), 429, "rate_limited");
    // primele 15 ies din fereastră; încercările refuzate ale telefonului (acum 31 s) ar fi fost încă în ea
    vi.setSystemTime((clock += 31_000));
    for (let i = 0; i < 6; i++) expect((await post(body(STATS, "phone-b"), ip)).status).toBe(200);
    expect(create).toHaveBeenCalledTimes(21);
  });

  it("plafonul pe oră: 120 de apeluri pe instanță, apoi 429 chiar cu bugetul pe minut liber; după o oră intră din nou", async () => {
    vi.setSystemTime((clock += 2 * 3_600_000)); // oră curată, fără apelurile testelor de mai sus
    const start = clock;
    for (let i = 0; i < 120; i++) {
      if (i && i % 15 === 0) vi.setSystemTime((clock += 61_000)); // minut nou: bugetul pe minut e iar liber
      expect((await post(body(STATS, `h-${i}`))).status).toBe(200);
    }
    expect(create).toHaveBeenCalledTimes(120);
    vi.setSystemTime((clock += 61_000));
    const res = await post(body(STATS, "h-120"));
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(60); // așteaptă plafonul pe oră, nu minutul
    expect(create).toHaveBeenCalledTimes(120);
    vi.setSystemTime((clock = start + 3_600_000 + 1)); // primele 15 au ieșit din ora glisantă
    expect((await post(body(STATS, "h-121"))).status).toBe(200);
    expect(create).toHaveBeenCalledTimes(121);
    vi.setSystemTime((clock += 2 * 3_600_000)); // testele de după pornesc cu ora curată
  });
});

describe("Art. 9.5: body-ul exact trimis de telefon nu conține nicio poreclă", () => {
  it("DEMO42 → fetchCrewAwards: doar M-id-uri și cifre, iar cererea trece de schema serverului", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ awards: [], dropped: 0 }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const members = withDemoNominee("DEMO42", demoCrewData().members);
    const { stats } = toAwardStats(members)!;
    expect(await fetchCrewAwards(stats)).toEqual({ awards: [] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/crew-awards");
    const sent = String(init.body);
    expect(sent).toContain('"M1"');
    for (const m of members) expect(sent).not.toContain(m.nickname);
    for (const s of [...demoCrew.members.map((m) => m.nickname), demoCrew.name, "nickname", "isMe", "slotId", "d3-main"]) expect(sent).not.toContain(s);
    expect(CrewAwardsRequest.safeParse(JSON.parse(sent)).success).toBe(true);
  });

  it("client: non-2xx, JSON stricat sau rețea căzută → null", async () => {
    const { stats } = toAwardStats(demoCrewData().members)!;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "x", message: "y" }), { status: 502 })));
    expect(await fetchCrewAwards(stats)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>", { status: 200 })));
    expect(await fetchCrewAwards(stats)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await fetchCrewAwards(stats)).toBeNull();
  });
});
