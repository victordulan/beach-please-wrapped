import { describe, it, expect } from "vitest";
import { windowScore, peakG, linearMagnitude, smooth } from "@/lib/mosh/score";

const fill = (v: number, n = 60) => Array.from({ length: n }, () => v);

describe("windowScore", () => {
  it("0 → 0", () => expect(windowScore(fill(0))).toBe(0));
  it("1.5 (podea) → 0", () => expect(windowScore(fill(1.5))).toBe(0));
  it("15 (plafon) → 100", () => expect(windowScore(fill(15))).toBe(100));
  it("30 → 100 (limitat)", () => expect(windowScore(fill(30))).toBe(100));
  it("8.25 → 50", () => expect(windowScore(fill(8.25))).toBe(50));
  it("fereastră goală → 0", () => expect(windowScore([])).toBe(0));
});

describe("peakG", () => {
  it("[0, 9.81, 19.62] → 2.0", () => expect(peakG([0, 9.81, 19.62])).toBe(2.0));
});

describe("linearMagnitude", () => {
  it("cu acceleration {3,4,0} → 5, indiferent de gravitație", () => {
    const r = linearMagnitude(
      { acceleration: { x: 3, y: 4, z: 0 }, accelerationIncludingGravity: { x: 100, y: 100, z: 100 } },
      { x: 50, y: -20, z: 9.81 },
    );
    expect(r.magnitude).toBe(5);
  });
  it("fără acceleration: scade gravitația estimată (low-pass)", () => {
    const g = { x: 0, y: 0, z: 9.81 };
    const r = linearMagnitude({ acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 } }, g);
    expect(r.magnitude).toBeCloseTo(0, 5);
    expect(r.gravityEstimate.z).toBeCloseTo(9.81, 5);
  });
});

describe("smooth", () => {
  it("smooth(0, 100) → 30", () => expect(smooth(0, 100)).toBe(30));
});
