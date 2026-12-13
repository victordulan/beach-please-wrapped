// Fluxul real (lib/wrapped/story generateStory): momentele AI ajung în StoryOutput; replica „” (respinsă pe server
// la verificarea faptelor) cade pe textul local, fără eticheta AI. Claude e simulat (fără apeluri plătite).
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchWrappedAI } = vi.hoisted(() => ({ fetchWrappedAI: vi.fn() }));
vi.mock("@/lib/ai/client", async (orig) => ({ ...(await orig<typeof import("@/lib/ai/client")>()), fetchWrappedAI }));

import { PERSONAS } from "@/lib/ai/personas";
import { buildWrappedStats } from "@/lib/stats";
import { generateStory } from "@/lib/wrapped/story";

const CAPTIONS = { intro: "a", sets: "b", night: "c", mosh: "d", moments: "e", outro: "f" };
const MOMENTS = ["Ultima poză: 04:12, vineri noaptea.", "Ai stat cam 1h 10m la un set."];
const run = () =>
  generateStory({ media: [], inWindowMedia: [], matches: [], signals: [], peaks: [], buildWrappedStats, consentImages: false });

describe("generateStory + momentele AI", () => {
  beforeEach(() => fetchWrappedAI.mockReset());

  it("cu momente de la AI → aiMoments în ieșire", async () => {
    fetchWrappedAI.mockResolvedValue({ persona: "night_shift", personaLine: "Ultima poză la 04:12.", captions: CAPTIONS, moments: MOMENTS });
    const out = await run();
    expect(out.aiMoments).toEqual(MOMENTS);
  });

  it("fără AI sau fără momente → fără aiMoments (fără card)", async () => {
    fetchWrappedAI.mockResolvedValue(null);
    expect("aiMoments" in (await run())).toBe(false);
    fetchWrappedAI.mockResolvedValue({ persona: "night_shift", personaLine: "x", captions: CAPTIONS });
    expect("aiMoments" in (await run())).toBe(false);
  });

  it("personaLine „” → replica locală, fără eticheta „text generat cu AI”", async () => {
    fetchWrappedAI.mockResolvedValue({ persona: "night_shift", personaLine: "", captions: CAPTIONS, moments: MOMENTS });
    const out = await run();
    const p = out.slides.find((s) => s.key === "persona");
    expect(p).toBeDefined();
    expect(p!.sub).toBe(PERSONAS.night_shift.defaultLine);
    expect(p!.badge).toBeUndefined();
    expect(out.slides.some((s) => s.sub === "")).toBe(false);
  });
});
