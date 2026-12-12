import { describe, expect, it } from "vitest";
import { compact, kFactor, reachValue } from "@/lib/dashboard";

describe("kFactor", () => {
  it("invite_click / story_shared", () => expect(kFactor(9, 6)).toBe(1.5));
  it("fără share-uri → null (afișat „—”)", () => expect(kFactor(3, 0)).toBeNull());
});

describe("reachValue", () => {
  it("1.000 de story-uri × 92 → 92.000 afișări, 495–1.305 $", () => {
    const r = reachValue(1000, 92, 5.38, 14.19);
    expect(r.impressions).toBe(92_000);
    expect(Math.round(r.usdLow)).toBe(495);
    expect(Math.round(r.usdHigh)).toBe(1305);
  });
});

describe("compact", () => {
  it("rotunjește pentru proiector", () => {
    expect(compact(2_576_000)).toBe("2,6 mil.");
    expect(compact(14_000)).toBe("14 mii");
    expect(compact(950)).toBe("950");
  });
});
