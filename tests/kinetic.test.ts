import { describe, expect, it } from "vitest";
import { charProgress, KINETIC, kineticTokens } from "@/lib/kinetic";

describe("#22.1 cifre cinetice", () => {
  it("pași de 120 ms între caractere, 320 ms pe caracter, un singur easing", () => {
    expect(KINETIC.stepMs).toBe(120);
    expect(KINETIC.durMs).toBe(320);
    expect(KINETIC.ease).toEqual([0.23, 1, 0.32, 1]);
  });
  it("fiecare caracter pornește cu 120 ms după cel dinainte", () => {
    const fps = 30;
    expect(charProgress(0, fps, 0, 0)).toBe(0);
    expect(charProgress(Math.ceil(0.32 * fps), fps, 0, 0)).toBe(1);
    expect(charProgress(Math.round(0.12 * fps) - 1, fps, 0, 1)).toBe(0); // al doilea încă n-a pornit
    expect(charProgress(Math.ceil((0.12 + 0.32) * fps), fps, 0, 1)).toBe(1);
  });
  it("monoton, între 0 și 1", () => {
    let prev = -1;
    for (let f = 0; f < 30; f++) {
      const p = charProgress(f, 30, 2, 1);
      expect(p).toBeGreaterThanOrEqual(prev);
      expect(p).toBeGreaterThanOrEqual(0);
      expect(p).toBeLessThanOrEqual(1);
      prev = p;
    }
  });
  it("reduce-motion: totul e la final din primul cadru", () => {
    expect(charProgress(0, 30, 10, 3, true)).toBe(1);
  });
  it("tokenii: cifrele se rotesc (ruleta), restul doar urcă; indexul numără caracterele vizibile", () => {
    expect(kineticTokens("4,8")).toEqual([
      { ch: "4", digit: true, k: 0 },
      { ch: ",", digit: false, k: 1 },
      { ch: "8", digit: true, k: 2 },
    ]);
    expect(kineticTokens("1 2").map((t) => t.k)).toEqual([0, -1, 1]);
  });
});
