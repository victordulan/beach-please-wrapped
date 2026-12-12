// POST /api/label-brief: gărzile (mărime, schemă, limite), refuzul, timeout-ul și ce pleacă la Claude.
// Claude e simulat: testul nu face niciun apel plătit.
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
// Ca helper-ul real: schema JSON + o funcție parse care NU trebuie să ajungă în cerere.
vi.mock("@anthropic-ai/sdk/helpers/beta/zod", () => ({
  betaZodOutputFormat: () => ({ type: "json_schema", schema: { type: "object" }, parse: () => null }),
}));

import { POST } from "@/app/api/label-brief/route";

const song = (idx: number, avg = 50, peak = 80) => ({ idx, phones: 4, avg, peak, seconds: 120 });
const SONGS = [song(1, 48.5), song(2, 71.2, 91), song(3, 55)];
const GOOD = {
  bestSongIdx: 2,
  insights: ["#2 a ridicat pit-ul: media 71,2 din 100.", "#1 a pornit mai jos (48,5).", "Eșantion mic: 4 telefoane pe piesă."],
  setlistMove: "Mută #2 spre final, ca vârf al setului.",
  sponsorMomentIdx: 2,
};

let ipSeq = 0;
const freshIp = () => `198.51.100.${++ipSeq}`;

function post(body: unknown, ip = freshIp(), headers: Record<string, string> = {}) {
  return POST(
    new Request("http://localhost/api/label-brief", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": `${ip}, 10.0.0.1`, ...headers },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

async function expectJsonError(res: Response, status: number, error: string) {
  expect(res.status).toBe(status);
  expect(res.headers.get("content-type")).toContain("application/json");
  expect(res.headers.get("cache-control")).toBe("no-store");
  const j = await res.json();
  expect(j.error).toBe(error);
  expect(typeof j.message).toBe("string");
  expect(Object.keys(j).sort()).toEqual(["error", "message"]); // nimic altceva (fără stack)
  return j;
}

// Răspunsul ca de la API-ul real: JSON-ul structurat stă într-un bloc text (după un bloc thinking gol).
const reply = (out: unknown = GOOD, stop_reason = "end_turn", extra: unknown[] = []) => ({
  stop_reason,
  content: [{ type: "thinking", thinking: "" }, ...extra, { type: "text", text: typeof out === "string" ? out : JSON.stringify(out) }],
});

// Ceas fals doar pentru Date: fiecare test pornește cu ferestre noi (inclusiv bugetul pe oră).
let clock = Date.UTC(2026, 11, 12, 20, 0, 0);
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime((clock += 2 * 3_600_000));
  create.mockReset();
  create.mockResolvedValue(reply());
  ctorOpts.length = 0;
});
afterEach(() => {
  vi.useRealTimers();
});

describe("POST /api/label-brief", () => {
  it("cifre valide → raportul validat, fără cache; cererea către Claude are doar cifrele", async () => {
    const res = await post({ songs: SONGS });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual(GOOD);

    expect(create).toHaveBeenCalledTimes(1);
    const p = create.mock.calls[0][0];
    expect(p.model).toBe("claude-opus-5-5");
    expect(p.betas).toEqual(["server-side-fallback-2026-07-01"]);
    expect(p.fallbacks).toBe("default");
    expect(p.output_config.effort).toBe("low");
    expect(p.output_config.format).toEqual({ type: "json_schema", schema: { type: "object" } }); // fără parse
    expect(ctorOpts[0]).toEqual({ timeout: 12_000, maxRetries: 0 });

    const msg = p.messages[0].content as string;
    expect(JSON.parse(msg.slice(msg.indexOf("[")))).toEqual(SONGS);
    expect(JSON.stringify(p.messages)).not.toMatch(/title|artist|nickname|deviceId/);
  });

  it("după un bloc fallback (alt model a preluat) → ultimul bloc text e răspunsul", async () => {
    create.mockResolvedValue(reply(GOOD, "end_turn", [{ type: "fallback", from: { model: "a" }, to: { model: "b" } }]));
    expect(await (await post({ songs: SONGS })).json()).toEqual(GOOD);
  });

  it("titlu, artist, deviceId, indici greșiți sau JSON stricat → 400, fără apel la Claude", async () => {
    const bad = [
      { songs: [{ ...song(1), title: "Piesa Test" }] },
      { songs: [{ ...song(1), artist: "Artist Test" }] },
      { songs: SONGS, deviceId: "k3j9x2ab" },
      { songs: [song(2), song(1)] },
      { songs: [] },
      { songs: Array.from({ length: 31 }, (_, i) => song(i + 1)) },
      "{",
      "",
    ];
    for (const b of bad) await expectJsonError(await post(b), 400, "bad_request");
    expect(create).not.toHaveBeenCalled();
  });

  it("Content-Length prea mare sau body peste 8 KB → 413", async () => {
    await expectJsonError(await post({ songs: SONGS }, freshIp(), { "content-length": String(64 * 1024) }), 413, "too_large");
    await expectJsonError(await post({ songs: SONGS, pad: "x".repeat(9000) }), 413, "too_large");
    expect(create).not.toHaveBeenCalled();
  });

  it("refuz → 422; JSON tăiat, text ne-JSON sau un raport invalid → 502", async () => {
    create.mockResolvedValueOnce(reply("Nu pot ajuta cu asta.", "refusal"));
    await expectJsonError(await post({ songs: SONGS }), 422, "refusal");
    create.mockResolvedValueOnce(reply('{"bestSongIdx": 2, "insi', "max_tokens"));
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
    create.mockResolvedValueOnce(reply("nu e JSON"));
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
    create.mockResolvedValueOnce(reply({ ...GOOD, bestSongIdx: 9 }));
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
    create.mockResolvedValueOnce(reply({ ...GOOD, setlistMove: "Piesa merge bine pe Spotify." }));
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
    create.mockResolvedValueOnce({ stop_reason: "end_turn", content: [{ type: "thinking", thinking: "" }] });
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
  });

  it("timeout → 504; altă eroare de la API → 502; nimic din cerere în log", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    create.mockRejectedValueOnce(new APIConnectionTimeoutError("timeout"));
    await expectJsonError(await post({ songs: SONGS }), 504, "timeout");
    create.mockRejectedValueOnce(new APIError("boom"));
    await expectJsonError(await post({ songs: SONGS }), 502, "upstream");
    expect(JSON.stringify(warn.mock.calls)).not.toContain("71.2");
    warn.mockRestore();
  });

  it("același IP: 6 pe minut, a 7-a → 429 cu retry-after, fără apel la Claude", async () => {
    const ip = freshIp();
    for (let i = 0; i < 6; i++) expect((await post({ songs: SONGS }, ip)).status).toBe(200);
    const res = await post({ songs: SONGS }, ip);
    await expectJsonError(res, 429, "rate_limited");
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect(create).toHaveBeenCalledTimes(6);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await post({ songs: SONGS }, ip)).status).toBe(200);
  });

  it("bugetul global: 10 pe minut și 60 pe oră, din orice IP", async () => {
    for (let i = 0; i < 10; i++) expect((await post({ songs: SONGS })).status).toBe(200);
    await expectJsonError(await post({ songs: SONGS }), 429, "rate_limited");
    for (let m = 0; m < 5; m++) {
      vi.setSystemTime(Date.now() + 61_000);
      for (let i = 0; i < 10; i++) expect((await post({ songs: SONGS })).status).toBe(200);
    }
    expect(create).toHaveBeenCalledTimes(60);
    vi.setSystemTime(Date.now() + 61_000); // minut nou, dar ora e plină
    await expectJsonError(await post({ songs: SONGS }), 429, "rate_limited");
    expect(create).toHaveBeenCalledTimes(60);
  });
});
