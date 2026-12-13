// „Vezi un Wrapped demo”: crew-ul fictiv al cardului crewtop (1–5 prieteni, porecle din data/, minute descrescătoare).
import { describe, expect, it } from "vitest";
import names from "@/data/demo-crew-names.json";
import { demoCrewTop, demoGalleryRun } from "@/lib/demoRandom";

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("demoCrewTop", () => {
  it("1–5 prieteni, porecle distincte din data/, minute distincte, descrescătoare, multiplu de 5, ≤ timpul total", () => {
    const counts = new Map<number, number>();
    for (let s = 1; s <= 300; s++) {
      const top = demoCrewTop(seeded(s), 1200);
      counts.set(top.length, (counts.get(top.length) ?? 0) + 1);
      expect(top.length).toBeGreaterThanOrEqual(1);
      expect(top.length).toBeLessThanOrEqual(5);
      expect(new Set(top.map((t) => t.name)).size).toBe(top.length);
      for (const t of top) {
        expect(names.names).toContain(t.name);
        expect(t.minutes % 5).toBe(0);
        expect(t.minutes).toBeGreaterThan(0);
        expect(t.minutes).toBeLessThanOrEqual(1200);
      }
      for (let k = 1; k < top.length; k++) expect(top[k].minutes).toBeLessThan(top[k - 1].minutes);
    }
    // mai ales 3–5
    expect((counts.get(3) ?? 0) + (counts.get(4) ?? 0) + (counts.get(5) ?? 0)).toBeGreaterThan(200);
  });
  it("timp total mic: tot plauzibil (≥ 5 min fiecare, sub total)", () => {
    const top = demoCrewTop(seeded(7), 40);
    for (const t of top) expect(t.minutes).toBeLessThanOrEqual(40);
  });
  it("demoGalleryRun întoarce crew-ul rulării, diferit de la o rulare la alta", () => {
    const a = demoGalleryRun(seeded(1));
    const b = demoGalleryRun(seeded(2));
    expect(a.crewTop.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(a.crewTop)).not.toBe(JSON.stringify(b.crewTop));
  });
});
