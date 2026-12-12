import { describe, expect, it } from "vitest";
import { fitWithin } from "@/lib/media/signalsPure";

describe("fitWithin (colaj micșorat, review #1)", () => {
  it("micșorează pe latura lungă, păstrând proporția", () => {
    expect(fitWithin(4032, 3024, 1080)).toEqual({ w: 1080, h: 810 });
    expect(fitWithin(3024, 4032, 1080)).toEqual({ w: 810, h: 1080 });
  });
  it("nu mărește pozele mici", () => {
    expect(fitWithin(800, 600, 1080)).toEqual({ w: 800, h: 600 });
  });
  it("nu întoarce niciodată 0", () => {
    expect(fitWithin(10000, 1, 1080).h).toBeGreaterThanOrEqual(1);
  });
});
