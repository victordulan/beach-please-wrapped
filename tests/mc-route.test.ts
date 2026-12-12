// POST /api/mc (F12, crainicul): gărzile, filtrul de replici și ce pleacă la Claude. Claude e simulat.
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

import { buildRequest, type MCInput } from "@/lib/stageMC";
import { SLOTS } from "@/lib/timetable";

let POST: (req: Request) => Promise<Response>;

const BODY = {
  venue: "stage",
  snapshot: { online: 12, avg: 74, max: 91, record: 80, trend: 12, leaderScore: 88, hasSong: true, crews: 0, gap: null },
  kinds: ["hype", "record"],
  round: 1,
};
const GOOD = { kind: "hype", tpl: "Sala arde la {avg}, nu vă opriți.", mood: "hype" };

let ipSeq = 0;
const freshIp = () => `203.0.113.${++ipSeq}`;

function post(body: unknown, ip = freshIp()) {
  return POST(
    new Request("http://localhost/api/mc", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

const reply = (out: unknown, stop_reason = "end_turn") => ({
  stop_reason,
  content: [{ type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }],
});

async function expectJsonError(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toContain("application/json");
  const j = await res.json();
  expect(j.error).toBe(error);
  expect(Object.keys(j).sort()).toEqual(["error", "message"]);
  return j;
}

beforeEach(async () => {
  vi.resetModules(); // limitele de pe modul pornesc de la zero
  ({ POST } = await import("@/app/api/mc/route"));
  create.mockReset();
  create.mockResolvedValue(reply({ lines: [GOOD] }));
  ctorOpts.length = 0;
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/mc", () => {
  it("cererea bună → 200 { lines }, cu modelul și parametrii analyze", async () => {
    const res = await post(BODY);
    expect(res.status).toBe(200);
    expect((await res.json()).lines).toEqual([GOOD]);
    expect(create).toHaveBeenCalledTimes(1);
    const p = create.mock.calls[0][0];
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.output_config.effort).toBe("low");
    expect(p.output_config.format.type).toBe("json_schema");
    expect("parse" in p.output_config.format).toBe(false);
    expect(p.fallbacks).toBe("default");
    expect(p.betas).toContain("server-side-fallback-2026-07-01");
    expect(p.max_tokens).toBeLessThanOrEqual(2000);
    for (const k of ["temperature", "top_p", "top_k", "thinking"]) expect(p).not.toHaveProperty(k);
    expect(ctorOpts[0]).toMatchObject({ maxRetries: 0 });
    expect((ctorOpts[0] as { timeout: number }).timeout).toBeLessThan(20_000);
  });

  it("Art. 9.5: nickname-urile, crew-urile și titlurile nu ajung la Claude (nici dacă cineva le bagă în body)", async () => {
    const input: MCInput = {
      venue: "battle",
      online: 9,
      avg: 70,
      max: 90,
      record: 82,
      hypeAt: 0,
      leader: { id: "SIMAAA", name: "Ion Popescu", score: 81 },
      runnerUp: { id: "SIMBBB", name: "Maria Ionescu", score: 79 },
      song: { key: 1, title: "Melodia Secretă" },
      crews: 2,
    };
    // corpul exact pe care îl trimite clientul + chei în plus puse de un atacator
    const body = { ...buildRequest(input, 4, ["overtake", "close"], 2), nickname: "Ion Popescu", songTitle: "Melodia Secretă" };
    create.mockResolvedValue(reply({ lines: [{ kind: "overtake", tpl: "{lider} trece în față, ce final.", mood: "hype" }] }));
    expect((await post(body)).status).toBe(200);
    const sent = JSON.stringify(create.mock.calls[0][0]);
    for (const leak of ["Ion Popescu", "Popescu", "Maria", "Secretă", "SIMAAA", "SIMBBB"]) expect(sent).not.toContain(leak);
    expect(sent).toContain('\\"gap\\":2'); // cifrele, da
  });

  it("filtrul: cifre, tip necerut, nume de artist → aruncate", async () => {
    const artist = SLOTS[0].artist;
    create.mockResolvedValue(
      reply({
        lines: [
          GOOD,
          { kind: "hype", tpl: "Avem 47 de oameni în pit", mood: "hype" },
          { kind: "song", tpl: "{melodia} a început, toată lumea sus", mood: "hype" },
          { kind: "record", tpl: `${artist} ar fi mândru de {record}`, mood: "funny" },
        ],
      }),
    );
    const res = await post(BODY);
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.lines).toEqual([GOOD]);
    expect(j.dropped).toBe(3);
  });

  it("filtrul de pe server: nume proprii, mărci și îndemnurile periculoase din probe-ul reviewerului → aruncate", async () => {
    const probe = [
      { kind: "hype", tpl: "Ca Messi, sala sare la {avg}.", mood: "funny" },
      { kind: "hype", tpl: "Red Bull vă dă aripi: {avg}.", mood: "hype" },
      { kind: "hype", tpl: "Andrei Șelaru sare cu voi.", mood: "hype" },
      { kind: "hype", tpl: "Faceți un wall of death.", mood: "hype" },
      { kind: "hype", tpl: "Crowd surf până la gard.", mood: "hype" },
      { kind: "hype", tpl: "Îmbrânciți-vă, sala.", mood: "hype" },
      { kind: "hype", tpl: "Dați din coate în pit.", mood: "hype" },
      { kind: "record", tpl: "Sala e plină de fraieri: {record}.", mood: "funny" },
    ];
    create.mockResolvedValue(reply({ lines: [GOOD, ...probe] }));
    const j = await (await post(BODY)).json();
    expect(j.lines).toEqual([GOOD]);
    expect(j.dropped).toBe(probe.length);
  });

  it("promptul: fără stilul de comentator sportiv (în nicio rundă), cu regula majusculelor și exemple care trec de filtru", async () => {
    const { PROMPT_EXAMPLES, OPENERS } = await import("@/lib/stageMC");
    for (let round = 0; round < 6; round++) {
      expect((await post({ ...BODY, round })).status).toBe(200);
    }
    const angles = new Set<string>();
    for (const [p] of create.mock.calls) {
      const state = JSON.parse(String(p.messages[0].content).split("\n")[1]);
      angles.add(state.unghi);
      expect(state.unghi).not.toMatch(/sportiv|comentator|finală|meci|campion/i);
    }
    expect(angles.size).toBeGreaterThanOrEqual(4); // stilurile rămase se rotesc în continuare
    const system: string = create.mock.calls[0][0].system;
    expect(system).not.toMatch(/comentator|finală/i);
    expect(system).toContain("QR");
    expect(system).toMatch(/fiecare propoziție începe/i);
    for (const e of PROMPT_EXAMPLES) expect(system).toContain(e.tpl);
    for (const w of ["hai", "sala", "toată", "încă", "recordul", "săriți", "aplauze"]) {
      expect(OPENERS).toContain(w);
      expect(system).toContain(w);
    }
    for (const w of ["wall of death", "circle pit", "crowd surfing", "stage diving", "gard"]) expect(system).toContain(w);
  });

  it("replicile vin fără „!” (regula de ton)", async () => {
    create.mockResolvedValue(reply({ lines: [{ kind: "hype", tpl: "Sala arde la {avg}!", mood: "hype" }] }));
    expect((await (await post(BODY)).json()).lines[0].tpl).toBe("Sala arde la {avg}.");
  });

  it("nicio replică bună → 422 no_lines; refuz → 422; JSON stricat sau tăiat → 502", async () => {
    create.mockResolvedValue(reply({ lines: [{ kind: "hype", tpl: "Avem 47 de oameni", mood: "hype" }] }));
    await expectJsonError(await post(BODY), 422, "no_lines");
    create.mockResolvedValue(reply("Nu pot ajuta cu asta.", "refusal"));
    await expectJsonError(await post(BODY), 422, "refusal");
    create.mockResolvedValue(reply("nu e json"));
    await expectJsonError(await post(BODY), 502, "upstream");
    create.mockResolvedValue(reply('{"lines":[{"kind":"hy', "max_tokens"));
    await expectJsonError(await post(BODY), 502, "upstream");
  });

  it("body prea mare → 413 fără apel; JSON stricat / kinds gol / care → 400", async () => {
    await expectJsonError(await post({ ...BODY, pad: "x".repeat(5000) }), 413, "too_large");
    expect(create).not.toHaveBeenCalled();
    await expectJsonError(await post("{nu e json"), 400, "bad_request");
    await expectJsonError(await post({ ...BODY, kinds: [] }), 400, "bad_request");
  });

  it("„care” nu pleacă niciodată la AI → 400", async () => {
    await expectJsonError(await post({ ...BODY, kinds: ["care"] }), 400, "bad_request");
    await expectJsonError(await post({ ...BODY, snapshot: { ...BODY.snapshot, avg: 101 } }), 400, "bad_request");
    expect(create).not.toHaveBeenCalled();
  });

  it("rate limit: 4/min pe IP, apoi 429 cu Retry-After", async () => {
    const ip = freshIp();
    for (let i = 0; i < 4; i++) expect((await post(BODY, ip)).status).toBe(200);
    const res = await post(BODY, ip);
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
  });

  it("buget global: 6/min pe instanță, din orice IP", async () => {
    for (let i = 0; i < 6; i++) expect((await post(BODY)).status).toBe(200);
    const res = await post(BODY);
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(create).toHaveBeenCalledTimes(6);
  });

  it("timeout → 504; altă eroare → 502, fără detalii interne", async () => {
    create.mockRejectedValue(new APIConnectionTimeoutError("t"));
    await expectJsonError(await post(BODY), 504, "timeout");
    create.mockRejectedValue(new Error("secretFn at /var/task/x.js"));
    const j = await expectJsonError(await post(BODY), 502, "upstream");
    expect(JSON.stringify(j)).not.toContain("secretFn");
  });
});
