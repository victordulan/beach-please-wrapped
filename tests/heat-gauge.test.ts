import { describe, expect, it } from "vitest";
import { heatStep as gaugeHeatStep, scoreInk as gaugeScoreInk } from "@/components/mosh/HeatGauge";
import { HEAT } from "@/lib/brand";
import { angleOf, heatStep, LED_GAP, LEDS, ledColor, ledSegments, litCount, scoreInk, SWEEP, tierOf } from "@/lib/heatGauge";

/** Punctele „M x y” și „L x y” dintr-un path de LED (colțurile segmentului de inel). */
const corners = (d: string) =>
  [...d.matchAll(/[ML]\s*(-?[\d.]+)\s+(-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));

describe("heatGauge: geometria", () => {
  const g = { cx: 540, cy: 1010, rOut: 430, rIn: 340 };
  const segs = ledSegments(g);

  it("42 de LED-uri pe 240°, cu golul jos", () => {
    expect(LEDS).toBe(42);
    expect(SWEEP).toBe(240);
    expect(segs).toHaveLength(42);
    expect(segs[0].a0).toBeCloseTo(-120 + LED_GAP / 2, 6);
    expect(segs[41].a1).toBeCloseTo(120 - LED_GAP / 2, 6);
    // pas constant, gol constant între vecini
    for (let i = 1; i < segs.length; i++) {
      expect(segs[i].a0 - segs[i - 1].a1).toBeCloseTo(LED_GAP, 6);
      expect(segs[i].a1 - segs[i].a0).toBeCloseTo(SWEEP / LEDS - LED_GAP, 6);
    }
  });

  it("colțurile stau pe razele date, cu 0° sus (sensul acelor de ceas)", () => {
    for (const s of segs) {
      const [o0, i1] = [corners(s.d)[0], corners(s.d)[1]];
      expect(Math.hypot(o0.x - g.cx, o0.y - g.cy)).toBeCloseTo(g.rOut, 1);
      expect(Math.hypot(i1.x - g.cx, i1.y - g.cy)).toBeCloseTo(g.rIn, 1);
    }
    // LED-ul din mijloc (mijlocul lui 20 și 21) e sus; primul e în stânga-jos, ultimul în dreapta-jos
    const first = corners(segs[0].d)[0];
    const last = corners(segs[41].d)[0];
    expect(first.x).toBeLessThan(g.cx);
    expect(first.y).toBeGreaterThan(g.cy);
    expect(last.x).toBeGreaterThan(g.cx);
    expect(last.y).toBeGreaterThan(g.cy);
    expect((segs[20].mid + segs[21].mid) / 2).toBeCloseTo(0, 6);
  });

  it("6 LED-uri pe fiecare treaptă HEAT, de la rece la lime", () => {
    for (let i = 0; i < LEDS; i++) expect(segs[i].color).toBe(HEAT[Math.floor(i / 6)]);
    expect(ledColor(0)).toBe(HEAT[0]);
    expect(ledColor(41)).toBe(HEAT[6]);
  });

  it("angleOf: 0 → −120°, 50 → 0°, 100 → 120°, limitat la 0..100", () => {
    expect(angleOf(0)).toBe(-120);
    expect(angleOf(50)).toBe(0);
    expect(angleOf(100)).toBe(120);
    expect(angleOf(-5)).toBe(-120);
    expect(angleOf(140)).toBe(120);
  });
});

describe("heatGauge: câte LED-uri se aprind", () => {
  it("lit ≈ round(scor / 100 × 42), limitat la 0..42", () => {
    expect(litCount(94)).toBe(39);
    expect(litCount(50)).toBe(21);
    expect(litCount(0)).toBe(0);
    expect(litCount(100)).toBe(42);
    expect(litCount(1)).toBe(0);
    expect(litCount(2)).toBe(1);
    expect(litCount(-3)).toBe(0);
    expect(litCount(250)).toBe(42);
    expect(litCount(Number.NaN)).toBe(0);
    // la jumătate fix (25 → 10,5 LED-uri) rotunjește în jos, ca telefonul
    expect(litCount(25)).toBe(10);
    for (let v = 0; v <= 100; v++) expect(Math.abs(litCount(v) - (v / 100) * LEDS)).toBeLessThanOrEqual(0.5);
  });

  it("aceeași regulă ca HeatGauge (LED-ul i e aprins când scorul trece de mijlocul lui)", () => {
    for (let v = 0; v <= 100; v += 0.25) {
      const legacy = Array.from({ length: LEDS }, (_, i) => v > ((i + 0.5) / LEDS) * 100).filter(Boolean).length;
      expect(litCount(v)).toBe(legacy);
    }
  });
});

describe("heatGauge: culorile (aceleași ca în Mosh Mode și pe /stage)", () => {
  it("heatStep și scoreInk = exporturile din components/mosh/HeatGauge, pentru 0..100", () => {
    for (let v = 0; v <= 100; v++) {
      expect(heatStep(v)).toBe(gaugeHeatStep(v));
      expect(scoreInk(v)).toBe(gaugeScoreInk(v));
    }
  });

  it("scoreInk: alb pe treptele reci, lime de la 86", () => {
    expect(scoreInk(20)).toBe("#FFFFFF");
    expect(scoreInk(94)).toBe("#73F94C");
    expect(scoreInk(86)).toBe("#73F94C");
    expect(scoreInk(85)).not.toBe("#73F94C");
  });

  it("tierOf: Încălzire 0–49, Mosh 50–69, Val 70–89, Cutremur 90+", () => {
    expect(tierOf(0).name).toBe("Încălzire");
    expect(tierOf(49).name).toBe("Încălzire");
    expect(tierOf(50).name).toBe("Mosh");
    expect(tierOf(69).name).toBe("Mosh");
    expect(tierOf(70).name).toBe("Val");
    expect(tierOf(89).name).toBe("Val");
    expect(tierOf(90).name).toBe("Cutremur");
    expect(tierOf(100).name).toBe("Cutremur");
  });
});
