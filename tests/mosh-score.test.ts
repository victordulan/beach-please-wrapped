import { describe, expect, it } from "vitest";
import { linearMagnitude, peakG, smooth, windowScore } from "@/lib/mosh/score";

const fill = (v: number, n = 20) => Array.from({ length: n }, () => v);
const g0 = { x: 0, y: 0, z: 0 };

describe("windowScore", () => {
  it("0 → 0", () => expect(windowScore(fill(0))).toBe(0));
  it("0.5 (floor) → 0", () => expect(windowScore(fill(0.5))).toBe(0));
  it("22 (ceil) → 100", () => expect(windowScore(fill(22))).toBe(100));
  it("30 → 100 (limitat)", () => expect(windowScore(fill(30))).toBe(100));
  it("11.25 → 50", () => expect(windowScore(fill(11.25))).toBe(50));
  // calibrare pe iPhone (12 dec): mers ≈ 2.2, sărituri ≈ 13.7 RMS m/s²
  it("mers (2.2) → 5–20", () => {
    const s = windowScore(fill(2.2));
    expect(s).toBeGreaterThanOrEqual(5);
    expect(s).toBeLessThanOrEqual(20);
  });
  it("sărituri (13.7) → 55–80", () => {
    const s = windowScore(fill(13.7));
    expect(s).toBeGreaterThanOrEqual(55);
    expect(s).toBeLessThanOrEqual(80);
  });
  it("fereastră goală → 0", () => expect(windowScore([])).toBe(0));
});

describe("peakG", () => {
  it("[0, 9.81, 19.62] → 2.0", () => expect(peakG([0, 9.81, 19.62])).toBe(2));
});

describe("linearMagnitude", () => {
  it("folosește acceleration când există, indiferent de gravitație", () => {
    const r = linearMagnitude(
      { acceleration: { x: 3, y: 4, z: 0 }, accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 } },
      { x: 1, y: 2, z: 3 },
    );
    expect(r.magnitude).toBe(5);
  });
  it("fără acceleration scade gravitația estimată (low-pass)", () => {
    // gravitația deja estimată exact → telefon nemișcat → ~0
    const r = linearMagnitude(
      { acceleration: null, accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 } },
      { x: 0, y: 0, z: 9.81 },
    );
    expect(r.magnitude).toBeCloseTo(0, 5);
    expect(r.gravityEstimate.z).toBeCloseTo(9.81, 5);
  });
  it("fără niciun vector → 0", () => {
    expect(linearMagnitude({ acceleration: null, accelerationIncludingGravity: null }, g0).magnitude).toBe(0);
  });
});

describe("smooth", () => {
  it("smooth(0, 100) → 30", () => expect(smooth(0, 100)).toBe(30));
});
