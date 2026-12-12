import { describe, expect, it } from "vitest";
import { toAnalyzeStats } from "@/lib/ai/client";
import { AnalyzeRequest } from "@/lib/ai/schema";
import { DEMO } from "@/lib/demo";

describe("toAnalyzeStats", () => {
  const sig = { selfieShare: 0.2, groupShare: 0.1, facesAvailable: true };

  it("produce o cerere validă pentru /api/analyze din demo", () => {
    const st = toAnalyzeStats(DEMO.stats, "mosh_pit_menace", sig);
    expect(AnalyzeRequest.safeParse({ mode: "text", stats: st }).success).toBe(true);
  });

  it("artiști unici, ordonați după minute", () => {
    const st = toAnalyzeStats(DEMO.stats, "mosh_pit_menace", sig);
    expect(new Set(st.sets).size).toBe(st.sets.length);
    expect(st.sets[0]).toBe(DEMO.stats.topArtist);
  });

  it("fără fețe → share-uri null; zile = număr de zile", () => {
    const st = toAnalyzeStats(DEMO.stats, "night_shift", { selfieShare: 0, groupShare: 0, facesAvailable: false });
    expect(st.selfieShare).toBeNull();
    expect(st.groupShare).toBeNull();
    expect(st.daysPresent).toBe(DEMO.stats.daysPresent.length);
    expect(st.latestShot).toBe(DEMO.stats.latestShot?.label);
  });
});
