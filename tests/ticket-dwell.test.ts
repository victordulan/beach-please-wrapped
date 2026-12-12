import { describe, expect, it } from "vitest";
import { dwellMinutes } from "@/lib/ticketWrapped";

describe("dwellMinutes (cât ai stat efectiv în fața scenei, estimat)", () => {
  it("e determinist pentru același set și aceeași scanare", () => {
    expect(dwellMinutes("d1-main-2200", "2026-07-08T21:50:00+03:00", 60)).toBe(dwellMinutes("d1-main-2200", "2026-07-08T21:50:00+03:00", 60));
  });
  it("stă între 15 minute și mai puțin decât tot setul", () => {
    for (let k = 0; k < 200; k++) {
      const m = dwellMinutes(`slot-${k}`, `scan-${k}`, 60);
      expect(m).toBeGreaterThanOrEqual(15);
      expect(m).toBeLessThan(60);
    }
  });
  it("nu dă mereu aceeași valoare", () => {
    const vals = new Set(Array.from({ length: 30 }, (_, k) => dwellMinutes(`slot-${k}`, "x", 75)));
    expect(vals.size).toBeGreaterThan(5);
  });
  it("sub 15 minute de suprapunere păstrează suprapunerea", () => {
    expect(dwellMinutes("a", "b", 12)).toBe(12);
    expect(dwellMinutes("a", "b", 15)).toBe(15);
  });
});
