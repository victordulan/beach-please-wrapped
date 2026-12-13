import { describe, expect, it } from "vitest";
import { brandLineText, isRealMoshOnDemo } from "@/components/story/remotion/WrappedComposition";
import { DEMO_FESTIVAL_LABEL } from "@/lib/demo";

// Victor, 13 dec: Mosh → Wrapped (/wrapped?demo&from=mosh) = demo cu recordul REAL pe cardul mosh. Pe cardul ăla capsula
// spune „Record real · restul demo” și linia de brand nu spune „date simulate”; celelalte carduri rămân marcate demo.
const real = { variant: "today" as const, eyebrow: "Măsurat azi, la 08:01, în Mosh Mode", score: 77, simulated: false };
const fake = { variant: "festival" as const, eyebrow: "Vineri noaptea · 01:22", score: 64, simulated: true };
const base = { festival: DEMO_FESTIVAL_LABEL, edition: "2026" };

describe("isRealMoshOnDemo", () => {
  it("doar demo + vârf real (nesimulat, nu gol)", () => {
    expect(isRealMoshOnDemo({ demo: true, mosh: real })).toBe(true);
    expect(isRealMoshOnDemo({ demo: true, mosh: fake })).toBe(false);
    expect(isRealMoshOnDemo({ demo: true, mosh: { variant: "empty", eyebrow: "", simulated: false } })).toBe(false);
    expect(isRealMoshOnDemo({ demo: false, mosh: real })).toBe(false);
    expect(isRealMoshOnDemo({ demo: true })).toBe(false);
  });
});

describe("brandLineText pe cardul mosh", () => {
  it("record real în demo → „record real”, fără „date simulate”", () => {
    const t = brandLineText({ ...base, demo: true, mosh: real }, "mosh");
    expect(t.endsWith(" · record real")).toBe(true);
    expect(t).not.toContain("simulat");
  });
  it("celelalte carduri și demo-ul obișnuit rămân „date simulate”", () => {
    expect(brandLineText({ ...base, demo: true, mosh: real }, "intro").endsWith("date simulate")).toBe(true);
    expect(brandLineText({ ...base, demo: true, mosh: real })).toBe(brandLineText(base));
    expect(brandLineText({ ...base, demo: true, mosh: fake }, "mosh").endsWith("date simulate")).toBe(true);
  });
});
