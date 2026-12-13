// Cardul „Festivalul tău, povestit de AI” (juriu, 13 dec): apare doar cu momente scrise de AI, chiar înaintea
// tipului de festivalier, și nu se taie niciodată din buget.
import { describe, expect, it } from "vitest";
import { ACT_OF, CARD_FRAMES, DROP_ORDER, MAX_CARDS, ORDER, cardAria, expandStory, framesOf } from "@/lib/quizFlow";
import { musicFor } from "@/lib/storyAudio";
import { aiMomentsOf } from "@/lib/storyExtras";
import type { SlideData } from "@/lib/types";

const sl = (key: string): SlideData => ({ key, title: key, big: key });
const SLIDES = ["intro", "sets", "night", "mosh", "wristband", "moments", "persona", "outro"].map(sl);
const MOMENTS = ["Vineri noaptea, la 01:22, ai dat 94 în pit.", "Ultima poză: 04:12, sâmbătă dimineața.", "Ai stat cam 1h 10m la un set."];
const keys = (x: Parameters<typeof expandStory>[1], slides = SLIDES, max?: number) => expandStory(slides, x, max).slides.map((s) => s.key);

describe("ordinea și poarta cardului aimoments", () => {
  it("în ORDER chiar înaintea tipului de festivalier, la finalul actului 3 (persona deschide actul 4), pe grila de 15 cadre", () => {
    expect(ORDER.indexOf("aimoments")).toBe(ORDER.indexOf("persona") - 1);
    expect(ACT_OF.aimoments).toBe(3);
    expect(CARD_FRAMES.aimoments).toBe(framesOf("aimoments"));
    expect(CARD_FRAMES.aimoments % 15).toBe(0);
    expect(CARD_FRAMES.aimoments).toBeGreaterThanOrEqual(240); // 2–3 propoziții: timp de citit
  });

  it("apare doar cu ≥ 2 momente AI, chiar înaintea persona; fără AI nu există card (nimic fals local)", () => {
    const k = keys({ aiMoments: MOMENTS });
    expect(k.indexOf("aimoments")).toBe(k.indexOf("persona") - 1);
    expect(keys({ aiMoments: MOMENTS.slice(0, 2) })).toContain("aimoments");
    expect(keys({})).not.toContain("aimoments");
    expect(keys({ aiMoments: [MOMENTS[0]] })).not.toContain("aimoments");
    expect(keys({ aiMoments: [] })).not.toContain("aimoments");
  });

  it("cardul virtual n-are PNG de la L1 (orig = -1)", () => {
    const e = expandStory(SLIDES, { aiMoments: MOMENTS });
    expect(e.orig[e.slides.findIndex((s) => s.key === "aimoments")]).toBe(-1);
  });

  it("nu se taie din buget: peste 14 carduri pleacă altele", () => {
    expect(DROP_ORDER as readonly string[]).not.toContain("aimoments");
    const many = ["intro", "sets", "stage", "night", "crowd", "mosh", "wristband", "moments", "persona", "outro"].map(sl);
    const x = {
      aiMoments: MOMENTS,
      minutes: { total: 300, h: 5, m: 0, perDay: [] },
      top5: [1, 2, 3].map((n) => ({ name: `A${n}`, minutes: 60, label: "1h 00m" })),
      ontime: { hits: 4, eligible: 5 },
      golden: { count: 4, from: "20:00", to: "21:15" },
      clock: { peakHour: "23", peakMinutes: 90, afterMidnightPct: 30, byHour: [] },
      firstLast: { first: { artist: "A", when: "joi", at: "21:00", x: 0 }, last: { artist: "B", when: "vineri", at: "01:00", x: 1 }, between: 3 },
    };
    const k = keys(x, many);
    expect(k.length).toBeLessThanOrEqual(MAX_CARDS);
    expect(k).toContain("aimoments");
  });
});

describe("aiMomentsOf: momentele AI → extras (fără ele, câmpul lipsește)", () => {
  it("2–3 texte curate; altfel undefined", () => {
    expect(aiMomentsOf({ moments: MOMENTS })).toEqual(MOMENTS);
    expect(aiMomentsOf({ moments: [...MOMENTS, "al patrulea"] })).toEqual(MOMENTS);
    expect(aiMomentsOf({ moments: ["  a ", " ", "b", "a"] })).toEqual(["a", "b"]); // curățate, fără goluri și dubluri
    expect(aiMomentsOf({ moments: [" ", MOMENTS[0], MOMENTS[0]] })).toBeUndefined(); // un singur text real → sub 2
  });
  it("null, fără moments, un singur moment, tipuri greșite → undefined", () => {
    expect(aiMomentsOf(null)).toBeUndefined();
    expect(aiMomentsOf({})).toBeUndefined();
    expect(aiMomentsOf({ moments: [MOMENTS[0]] })).toBeUndefined();
    expect(aiMomentsOf({ moments: "text" as unknown as string[] })).toBeUndefined();
    expect(aiMomentsOf({ moments: [1, 2] as unknown as string[] })).toBeUndefined();
  });
});

describe("cititoarele de ecran și muzica", () => {
  it("aria: titlul cardului, momentele și faptul că textul e generat cu AI", () => {
    const a = cardAria(sl("aimoments"), { aiMoments: MOMENTS }, 12, 14);
    expect(a).toMatch(/^Cardul 13 din 14\. Festivalul tău, povestit de AI\./);
    for (const m of MOMENTS) expect(a).toContain(m);
    expect(a).toMatch(/generat cu AI/);
  });
  it("are muzică (cardul pomenește artiști și piese)", () => {
    expect(musicFor("aimoments")).not.toBeNull();
  });
});
