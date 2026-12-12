import { describe, expect, it } from "vitest";
import { loudnessFromSamples, motionFromFrames, videoMoshScore, motionOnlyScore } from "@/lib/media/videoMoshPure";

const W = 64 * 36;
const frame = (v: number) => new Uint8ClampedArray(W).fill(v);

describe("motionFromFrames", () => {
  it("cadre identice → 0", () => expect(motionFromFrames([frame(100), frame(100), frame(100)])).toBe(0));
  it("cadre alternând alb/negru → 1", () => expect(motionFromFrames([frame(0), frame(255), frame(0), frame(255)])).toBe(1));
  it("sub 2 cadre → 0", () => expect(motionFromFrames([frame(0)])).toBe(0));
});

describe("videoMoshScore", () => {
  it("(0.25, −6) → 100", () => expect(videoMoshScore(0.25, -6)).toBe(100));
  it("(0.02, −40) → 0", () => expect(videoMoshScore(0.02, -40)).toBe(0));
  it("doar mișcare: 0.25 → 100, 0.02 → 0", () => {
    expect(motionOnlyScore(0.25)).toBe(100);
    expect(motionOnlyScore(0.02)).toBe(0);
  });
});

describe("loudnessFromSamples", () => {
  it("semnal constant 0.5 → ≈ −6.02 dBFS", () =>
    expect(loudnessFromSamples(new Float32Array(1000).fill(0.5))).toBeCloseTo(-6.02, 1));
  it("liniște → −Infinity nu, ci un minim finit", () =>
    expect(Number.isFinite(loudnessFromSamples(new Float32Array(100)))).toBe(true));
});
