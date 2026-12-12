import { describe, expect, it } from "vitest";
import { BEAT, countAt, EASE, exitAt, fadeAt, SPRINGS, springAt, type SpringPreset } from "@/lib/motion";

const FPS = 30;
const curve = (preset: SpringPreset, frames = 120, clamp = false) =>
  Array.from({ length: frames + 1 }, (_, f) => springAt(f, FPS, preset, 0, clamp));
const peaksAbove = (v: number[], eps: number) =>
  v.filter((x, f) => f > 0 && f < v.length - 1 && x > 1 + eps && x >= v[f - 1] && x >= v[f + 1]);

describe("SPRINGS (spec §3, Apple durată/bounce → Remotion)", () => {
  it("are exact valorile din spec, cu masă 1 și fără overshootClamping pe preset", () => {
    expect(SPRINGS).toEqual({
      snappy: { mass: 1, stiffness: 322, damping: 31.6 },
      smooth: { mass: 1, stiffness: 158, damping: 25.1 },
      hero: { mass: 1, stiffness: 110, damping: 17.2 },
      flip: { mass: 1, stiffness: 81, damping: 14.4 },
      celebrate: { mass: 1, stiffness: 81, damping: 12.2 },
      slow: { mass: 1, stiffness: 49, damping: 14 },
    });
  });

  it("smooth și slow nu depășesc niciodată 1 și urcă monoton", () => {
    for (const p of ["smooth", "slow"] as const) {
      const v = curve(p);
      expect(Math.max(...v)).toBeLessThanOrEqual(1 + 1e-9);
      for (let f = 1; f < v.length; f++) expect(v[f]).toBeGreaterThanOrEqual(v[f - 1] - 1e-12);
    }
  });

  it("hero depășește o singură dată, cu ~1,1% (spec §3: ≤ 2%), apoi se așază", () => {
    const v = curve("hero");
    const max = Math.max(...v);
    expect(max - 1).toBeGreaterThan(0.008);
    expect(max - 1).toBeLessThan(0.02);
    expect(peaksAbove(v, 1e-3)).toHaveLength(1); // o singură depășire vizibilă (> 0,1%)
    for (let f = 30; f <= 120; f++) expect(Math.abs(v[f] - 1)).toBeLessThan(0.001);
  });

  it("celebrate depășește ~5,4% (≤ 6%), o singură dată vizibil", () => {
    const v = curve("celebrate");
    const max = Math.max(...v);
    expect(max - 1).toBeGreaterThan(0.045);
    expect(max - 1).toBeLessThanOrEqual(0.06);
    expect(peaksAbove(v, 1e-3)).toHaveLength(1);
  });

  it("snappy și flip depășesc puțin (≤ 2%)", () => {
    expect(Math.max(...curve("snappy")) - 1).toBeLessThan(0.005);
    expect(Math.max(...curve("flip")) - 1).toBeLessThan(0.02);
  });

  it("toate se așază pe 1 (la 3 s după pornire, abaterea < 0,1%)", () => {
    for (const p of Object.keys(SPRINGS) as SpringPreset[]) {
      const v = curve(p, 90);
      expect(v[0]).toBe(0);
      expect(Math.abs(v[90] - 1)).toBeLessThan(0.001);
    }
  });
});

describe("springAt", () => {
  it("stă pe 0 până la delay, apoi pornește", () => {
    expect(springAt(9, FPS, "smooth", 10)).toBe(0);
    expect(springAt(10, FPS, "smooth", 10)).toBe(0);
    expect(springAt(16, FPS, "smooth", 10)).toBeGreaterThan(0.5);
    expect(springAt(16, FPS, "smooth", 10)).toBeCloseTo(springAt(6, FPS, "smooth", 0), 10);
  });

  it("presetul implicit e smooth", () => {
    expect(springAt(8, FPS)).toBe(springAt(8, FPS, "smooth", 0));
  });

  it("clampOvershoot taie depășirea (opacitate, umpleri)", () => {
    expect(Math.max(...curve("hero", 120, true))).toBeLessThanOrEqual(1);
    expect(Math.max(...curve("celebrate", 120, true))).toBeLessThanOrEqual(1);
  });
});

describe("exitAt (Easing.in(cubic), 6 cadre, −24 px + opacitate)", () => {
  it("pleacă de pe loc și ajunge la −24 px / invizibil în 6 cadre", () => {
    expect(exitAt(40, 50)).toEqual({ y: 0, opacity: 1 });
    expect(exitAt(50, 50)).toEqual({ y: 0, opacity: 1 });
    expect(exitAt(53, 50).y).toBeCloseTo(-3, 6); // in(cubic)(.5) = .125
    expect(exitAt(53, 50).opacity).toBeCloseTo(0.875, 6);
    expect(exitAt(56, 50)).toEqual({ y: -24, opacity: 0 });
    expect(exitAt(90, 50)).toEqual({ y: -24, opacity: 0 });
  });
});

describe("grila și easing-urile", () => {
  it("un beat are 15 cadre (120 BPM la 30 fps)", () => {
    expect(BEAT).toBe(15);
    expect((60 / 120) * FPS).toBe(BEAT);
  });

  it("tick (ease-out expo) pornește din 0 și ajunge exact la 1", () => {
    expect(EASE.tick(0)).toBe(0);
    expect(EASE.tick(1)).toBe(1);
    expect(EASE.tick(0.3)).toBeGreaterThan(0.85);
  });

  it("time e simetric (inOut cubic) și exit pornește lent", () => {
    expect(EASE.time(0.5)).toBeCloseTo(0.5, 10);
    expect(EASE.exit(0.5)).toBeCloseTo(0.125, 10);
  });

  it("fadeAt: 200 ms (6 cadre la 30 fps) de la cadrul lui", () => {
    expect(fadeAt(9, FPS, 10)).toBe(0);
    expect(fadeAt(13, FPS, 10)).toBeCloseTo(0.5, 10);
    expect(fadeAt(16, FPS, 10)).toBe(1);
  });

  it("countAt: from → to exact, monoton, cu ease-out", () => {
    expect(countAt(25, 0, 692, 26, 30)).toBe(0);
    expect(countAt(26, 0, 692, 26, 30)).toBe(0);
    expect(countAt(56, 0, 692, 26, 30)).toBe(692);
    expect(countAt(200, 0, 692, 26, 30)).toBe(692);
    expect(countAt(36, 0, 692, 26, 30)).toBeGreaterThan(692 * 0.85);
    let prev = -1;
    for (let f = 26; f <= 56; f++) {
      const v = countAt(f, 0, 692, 26, 30);
      expect(v).toBeGreaterThanOrEqual(prev);
      prev = v;
    }
    expect(Math.round(countAt(55, 0, 692, 26, 30))).toBe(692);
  });
});
