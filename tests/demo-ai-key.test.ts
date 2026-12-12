// e2e W3 (rest): cheia textului AI al demo-ului nu depinde de scorul de mosh al telefonului.
import { describe, expect, it } from "vitest";
import { DEMO, DEMO_AI_KEY, demoRun, demoSlideAI } from "@/lib/demo";
import { buildSlides } from "@/lib/slides";
import type { MoshPeak } from "@/lib/types";
import type { WrappedAI } from "@/lib/ai/schema";

const peak = (score: number): MoshPeak => ({ score, peakG: 3.1, at: new Date("2026-12-12T12:00:00Z"), source: "live", song: null });
const ai: WrappedAI = {
  persona: "mosh_pit_menace",
  personaLine: "Linie AI",
  captions: { intro: "i", sets: "s", night: "n", mosh: "Scor 94, legendar.", moments: "m", outro: "Ne vedem la anul." },
};

describe("demoRun", () => {
  it("aceeași cheie AI cu sau fără vârf live, oricare ar fi scorul (Mosh pe telefonul de pitch nu răcește demo-ul)", () => {
    // fără vârf live, scorul e aleatoriu (punctul 6): în bucket-ul mare (≥ 85) cheia e tot cea veche
    const keys = [demoRun(undefined, () => 0.999), demoRun(peak(12)), demoRun(peak(88))].map((r) => r.aiKey);
    expect(new Set(keys).size).toBe(1);
    expect(keys[0]).toBe(DEMO_AI_KEY);
  });
  it("cheia e cea pe care repetiția a umplut-o deja (bpw.demoAI.<scorul fictiv>)", () => {
    expect(DEMO_AI_KEY).toBe(`bpw.demoAI.${DEMO.stats.topMosh!.score}`);
  });
  it("AI-ul primește mereu statisticile fictive; story-ul arată vârful live", () => {
    const r = demoRun(peak(40));
    expect(r.aiStats.topMosh?.score).toBe(DEMO.stats.topMosh!.score);
    expect(r.stats.topMosh?.score).toBe(40);
    expect(r.liveMosh).toBe(true);
    expect(demoRun(undefined).liveMosh).toBe(false);
  });
});

describe("demoSlideAI", () => {
  it("fără AI → null", () => {
    expect(demoSlideAI(null, true)).toBeNull();
  });
  it("fără vârf live → caption-urile AI neatinse", () => {
    expect(demoSlideAI(ai, false)?.captions?.mosh).toBe("Scor 94, legendar.");
  });
  it("cu vârf live fără melodie → slide-ul mosh nu mai citează scorul fictiv din textul AI", () => {
    const r = demoRun(peak(40));
    const mosh = buildSlides(r.stats, "mosh_pit_menace", demoSlideAI(ai, r.liveMosh), {
      festivalName: "Demo Fest",
      nextEdition: "2027",
    }).find((s) => s.key === "mosh")!;
    expect(mosh.big).toBe("40");
    expect(mosh.sub).not.toContain("94");
    expect(mosh.sub).toMatch(/g\./);
    expect(mosh.aiNote).toBeUndefined();
  });
});
