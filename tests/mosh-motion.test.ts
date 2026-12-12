import { describe, expect, it } from "vitest";
import { isRealMotion } from "@/lib/mosh/motion";

const v = (x: number | null, y: number | null, z: number | null) => ({ x, y, z });

describe("isRealMotion", () => {
  it("Chrome pe desktop: un eveniment cu toate valorile null → nu e senzor", () => {
    expect(isRealMotion({ acceleration: v(null, null, null), accelerationIncludingGravity: v(null, null, null) })).toBe(false);
    expect(isRealMotion({ acceleration: null, accelerationIncludingGravity: null })).toBe(false);
    expect(isRealMotion({})).toBe(false);
  });

  it("telefon: acceleration sau doar accelerationIncludingGravity cu x/y/z numerice → real", () => {
    expect(isRealMotion({ acceleration: v(0.1, -0.2, 0.3), accelerationIncludingGravity: null })).toBe(true);
    expect(isRealMotion({ acceleration: null, accelerationIncludingGravity: v(0, 0, 9.81) })).toBe(true);
    expect(isRealMotion({ acceleration: v(0, 0, 0) })).toBe(true); // telefon pe masă: zero e tot o măsurătoare
  });

  it("valori parțiale sau ne-numerice → nu e real", () => {
    expect(isRealMotion({ acceleration: v(1, null, 2) })).toBe(false);
    expect(isRealMotion({ acceleration: v(Number.NaN, 0, 0) })).toBe(false);
    expect(isRealMotion({ acceleration: { x: "1", y: 0, z: 0 } as unknown as ReturnType<typeof v> })).toBe(false);
  });
});
