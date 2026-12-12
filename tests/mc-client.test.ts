// F12: clientul pentru /api/mc nu aruncă niciodată și re-verifică replicile; corpul trimis are doar cifre.
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchMCLines } from "@/lib/ai/mcClient";
import { buildRequest, type MCInput } from "@/lib/stageMC";

const INPUT: MCInput = {
  venue: "stage",
  online: 23,
  avg: 64,
  max: 88,
  record: 77,
  hypeAt: 0,
  leader: { id: "device-abc-123", name: "Ion Popescu", score: 88 },
  runnerUp: null,
  song: { key: 1734000000000, title: "Melodia Secretă" },
  crews: 0,
};
const REQ = buildRequest(INPUT, 6, ["hype", "leader"], 0);
const GOOD = { kind: "hype", tpl: "Sala arde la {avg}.", mood: "hype" };

function stub(res: Response | Error) {
  const f = vi.fn(async () => {
    if (res instanceof Error) throw res;
    return res;
  });
  vi.stubGlobal("fetch", f);
  return f;
}

afterEach(() => vi.unstubAllGlobals());

describe("fetchMCLines", () => {
  it("200 → replicile bune; cea cu cifre e aruncată pe client", async () => {
    stub(Response.json({ lines: [GOOD, { kind: "hype", tpl: "Avem 47 de telefoane", mood: "hype" }], dropped: 1 }));
    expect(await fetchMCLines(REQ)).toEqual({ ok: true, lines: [GOOD], dropped: 2 });
  });

  it("Art. 9.5: corpul exact trimis nu conține nickname, id de telefon sau titlu", async () => {
    const f = stub(Response.json({ lines: [GOOD] }));
    await fetchMCLines(REQ);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/mc");
    const body = init.body as string;
    for (const leak of ["Ion", "Popescu", "device-abc", "Secretă", "Melodia"]) expect(body).not.toContain(leak);
    expect(Object.keys(JSON.parse(body)).sort()).toEqual(["kinds", "round", "snapshot", "venue"]);
  });

  it("a doua verificare, pe proiector: un nume propriu sau o îmbrânceală care a scăpat de server e aruncată", async () => {
    stub(
      Response.json({
        lines: [GOOD, { kind: "hype", tpl: "Ca Messi, sala sare la {avg}.", mood: "funny" }, { kind: "hype", tpl: "Hai, îmbrânciți-vă la {avg}.", mood: "hype" }],
        dropped: 0,
      }),
    );
    expect(await fetchMCLines(REQ)).toEqual({ ok: true, lines: [GOOD], dropped: 2 });
  });

  it("429 cu retry-after → retryAfterMs", async () => {
    stub(Response.json({ error: "rate_limited", message: "x" }, { status: 429, headers: { "retry-after": "30" } }));
    expect(await fetchMCLines(REQ)).toEqual({ ok: false, retryAfterMs: 30_000 });
  });

  it("502 cu HTML, rețea picată, schemă greșită → { ok: false }, fără excepție", async () => {
    stub(new Response("<html>Bad gateway</html>", { status: 502 }));
    expect(await fetchMCLines(REQ)).toEqual({ ok: false });
    stub(new TypeError("Failed to fetch"));
    expect(await fetchMCLines(REQ)).toEqual({ ok: false });
    stub(Response.json({ lines: "nu" }));
    expect(await fetchMCLines(REQ)).toEqual({ ok: false });
  });
});
