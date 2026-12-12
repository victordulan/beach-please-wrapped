import { describe, expect, it } from "vitest";
import { crossedUp, crowdStats, HYPE_AT, nextRecord } from "@/lib/crowd";

const now = 100_000;
const p = (score: number, ageMs: number) => ({ score, receivedAt: now - ageMs });

describe("crowdStats", () => {
  it("3 telefoane cu 20, 40, 90 → media 50", () => {
    const s = crowdStats([p(20, 100), p(40, 500), p(90, 1000)], now);
    expect(s.avg).toBe(50);
    expect(s.live).toBe(3);
    expect(s.max).toBe(90);
  });
  it("un telefon mai vechi de 2,5 s nu intră în medie", () => {
    const s = crowdStats([p(20, 100), p(40, 500), p(90, 2600)], now);
    expect(s.avg).toBe(30);
    expect(s.live).toBe(2);
  });
  it("nimeni live → media 0", () => {
    expect(crowdStats([], now)).toEqual({ live: 0, avg: 0, max: 0 });
  });
});

describe("recordul sălii", () => {
  it("crește doar când media îl depășește", () => {
    expect(nextRecord(60, 87)).toBe(87);
    expect(nextRecord(87, 50)).toBe(87);
  });
});

describe("SALA FACE MOSH", () => {
  it("se declanșează doar la trecerea peste prag", () => {
    expect(crossedUp(65, 72)).toBe(true);
    expect(crossedUp(72, 80)).toBe(false);
    expect(crossedUp(80, 60)).toBe(false);
    expect(HYPE_AT).toBe(70);
  });
});
