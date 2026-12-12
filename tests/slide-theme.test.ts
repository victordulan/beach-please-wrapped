import { describe, expect, it } from "vitest";
import { BRAND as B } from "@/lib/brand";
import { slideTheme } from "@/lib/slideTheme";

const KEYS = ["quiz", "sets", "night", "mosh", "wristband", "moments", "persona"];

describe("#22.1 culoare plină diferită pe fiecare slide", () => {
  it("fiecare slide din mijloc are un fundal plin (o singură culoare)", () => {
    for (const k of KEYS) {
      const t = slideTheme(k);
      expect(t.from, k).toBe(t.to);
      expect(t.css, k).toBe(t.from);
    }
  });
  it("culorile sunt toate diferite și vin din tokenii AFTR", () => {
    const colors = KEYS.map((k) => slideTheme(k).from);
    expect(new Set(colors).size).toBe(KEYS.length);
    const tokens = new Set<string>(Object.values(B));
    for (const c of colors) expect(tokens.has(c), c).toBe(true);
  });
  it("textul are contrast: cerneală închisă pe fundal deschis, albă pe fundal închis", () => {
    const lum = (hex: string) => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    for (const k of KEYS) expect(ratio(slideTheme(k).from, slideTheme(k).ink), k).toBeGreaterThanOrEqual(4.5);
  });
});
