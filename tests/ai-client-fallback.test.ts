import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchWrappedAI, toAnalyzeStats } from "@/lib/ai/client";
import { DEMO } from "@/lib/demo";

const stats = toAnalyzeStats(DEMO.stats, "night_shift", { selfieShare: 0, groupShare: 0, facesAvailable: false });
const ok = {
  persona: "night_shift",
  personaLine: "x",
  captions: { intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro: "f" },
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

afterEach(() => vi.unstubAllGlobals());

describe("fetchWrappedAI: orice eroare → null (Wrapped-ul merge cu textele locale)", () => {
  it("429 (rate limit) → null", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json(429, { error: "rate_limited", message: "Prea multe cereri." })));
    expect(await fetchWrappedAI(stats)).toBeNull();
  });

  it("413 cu body HTML (limita platformei, nu JSON) → null", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>Request Entity Too Large</html>", { status: 413 })));
    expect(await fetchWrappedAI(stats)).toBeNull();
  });

  it("eroare de rețea → null", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("offline"))));
    expect(await fetchWrappedAI(stats)).toBeNull();
  });

  it("pozele refuzate (403/413/429) → reîncearcă doar cu text", async () => {
    const f = vi.fn(async (_url: string, init: RequestInit) =>
      JSON.parse(String(init.body)).mode === "images" ? json(403, { error: "images_disabled" }) : json(200, ok),
    );
    vi.stubGlobal("fetch", f);
    expect(await fetchWrappedAI(stats, ["/9j/AAAA"])).toEqual(ok);
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("trimite un deviceId (rate limit pe telefon, nu pe IP-ul comun al sălii)", async () => {
    const f = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(async () => json(200, ok));
    vi.stubGlobal("fetch", f);
    await fetchWrappedAI(stats);
    const body = JSON.parse(String(f.mock.calls[0][1].body));
    expect(typeof body.deviceId).toBe("string");
    expect(body.deviceId.length).toBeGreaterThan(0);
  });
});
