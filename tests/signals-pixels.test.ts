import { describe, expect, it } from "vitest";
import { brightnessOf, dedupeBoxes, laplacianVariance, tileRects, toGray } from "@/lib/media/signalsPure";

const rgba = (w: number, h: number, f: (x: number, y: number) => number) => {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = f(x, y);
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
  return d;
};

describe("pixeli", () => {
  it("alb → luminozitate 1, negru → 0", () => {
    expect(brightnessOf(toGray(rgba(8, 8, () => 255)))).toBeCloseTo(1, 2);
    expect(brightnessOf(toGray(rgba(8, 8, () => 0)))).toBe(0);
  });
  it("imagine uniformă → claritate 0; tablă de șah → claritate mare", () => {
    expect(laplacianVariance(toGray(rgba(16, 16, () => 128)), 16, 16)).toBe(0);
    const chess = laplacianVariance(toGray(rgba(16, 16, (x, y) => ((x + y) % 2 ? 255 : 0))), 16, 16);
    expect(chess).toBeGreaterThan(1000);
  });
});

describe("tileRects", () => {
  it("2×2 cu suprapunere acoperă toată imaginea", () => {
    const t = tileRects(1000, 800, 0.2);
    expect(t).toHaveLength(4);
    expect(Math.min(...t.map((r) => r.x))).toBe(0);
    expect(Math.max(...t.map((r) => r.x + r.w))).toBe(1000);
    expect(Math.max(...t.map((r) => r.y + r.h))).toBe(800);
    expect(t[0].w).toBeGreaterThan(500);
  });
});

describe("dedupeBoxes", () => {
  it("aceeași față găsită de două ori se numără o dată", () => {
    const a = { x: 100, y: 100, w: 50, h: 50 };
    const b = { x: 105, y: 102, w: 48, h: 50 };
    const c = { x: 400, y: 100, w: 50, h: 50 };
    expect(dedupeBoxes([a, b, c])).toHaveLength(2);
  });
});
